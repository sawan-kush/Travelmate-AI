import json
import re
import time
import urllib.request
from functools import lru_cache
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sentence_transformers import SentenceTransformer
from transformers import AutoTokenizer

BASE_DIR = Path(__file__).parent
OLLAMA_URL = "http://127.0.0.1:11434/api/generate"
OLLAMA_MODEL = "travelmate"
ADAPTER_DIR = BASE_DIR / "travelmate-lora-adapter-v2"
SYSTEM_PROMPT = "You are TravelMate AI, a customer support agent for TravelMate, an online travel agency."

tokenizer = AutoTokenizer.from_pretrained(ADAPTER_DIR)
text = (BASE_DIR / "policies.md").read_text(encoding="utf-8")
chunks = ["## " + part.strip() for part in text.split("\n## ")[1:]]
embedder = SentenceTransformer("all-MiniLM-L6-v2", device="cpu")
chunk_vectors = embedder.encode(chunks, normalize_embeddings=True)

bookings = {"BK9876": {"status": "cancelled", "cancelled_hours_before_departure": 10}}
flights = {"DL456": "on time", "SQ421": "delayed by 2 hours"}


def retrieve(question, k=2):
    query = embedder.encode([question], normalize_embeddings=True)[0]
    scores = chunk_vectors @ query
    return [chunks[i] for i in scores.argsort()[::-1][:k]]


def ollama(prompt, max_tokens):
    body = json.dumps({
        "model": OLLAMA_MODEL,
        "prompt": prompt,
        "raw": True,
        "stream": False,
        "keep_alive": -1,
        "options": {"temperature": 0, "num_predict": max_tokens, "num_ctx": 2048, "stop": ["<|im_end|>"]},
    }).encode()
    request = urllib.request.Request(OLLAMA_URL, data=body, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=110) as response:
            return json.loads(response.read())["response"].strip()
    except OSError as error:
        raise HTTPException(status_code=503, detail=f"Model server unavailable: {error}")


@lru_cache(maxsize=128)
def generate(system, question):
    messages = [{"role": "system", "content": system}, {"role": "user", "content": question}]
    prompt = tokenizer.apply_chat_template(messages, add_generation_prompt=True, tokenize=False)
    return ollama(prompt, 120)


def refund_reply(booking_id):
    record = bookings.get(booking_id)
    if record is None:
        return f"I couldn't find booking {booking_id}. Could you please check the booking ID?"
    if record["status"] != "cancelled":
        return f"Booking {booking_id} is not cancelled, so no refund is in progress."
    percent = 100 if record["cancelled_hours_before_departure"] >= 24 else 50
    return f"Booking {booking_id} qualifies for a {percent}% refund to your original payment method. Refunds take 7 business days."


def package_reply(days):
    if days >= 30:
        return f"Cancelling your holiday package {days} days before travel gets an 80% refund."
    if days >= 15:
        return f"Cancelling your holiday package {days} days before travel gets a 50% refund."
    return f"Cancelling your holiday package {days} days before travel gets no refund."


def flight_reply(flight_no):
    status = flights.get(flight_no)
    if status is None:
        return f"I couldn't find flight {flight_no}. Could you please check the flight number?"
    return f"Flight {flight_no} is {status}."


def answer(question, respond=generate):
    upper = question.upper()
    if re.fullmatch(r"\W*(HI|HII+|HELLO|HEY|GOOD (MORNING|AFTERNOON|EVENING))( THERE)?\W*", upper):
        return "Hello! How can I assist you today?"
    if re.fullmatch(r"\W*(THANKS|THANK YOU)( SO MUCH)?\W*", upper):
        return "You're welcome! Is there anything else I can help with?"
    ids = re.findall(r"BK\d+", upper)
    if ids and re.search(r"refund|money", question, re.IGNORECASE):
        return refund_reply(ids[0])
    days = re.search(r"(\d+)\s*days?", question, re.IGNORECASE)
    if days and re.search(r"package", question, re.IGNORECASE) and re.search(r"cancel", question, re.IGNORECASE):
        return package_reply(int(days.group(1)))
    flight = re.search(r"\b(?!BK)[A-Z]{2}\d{2,4}\b", upper)
    if "STATUS" in upper and flight:
        return flight_reply(flight.group(0))
    system = SYSTEM_PROMPT + "\n\nAnswer using only these policies:\n" + "\n\n".join(retrieve(question))
    for booking_id in ids:
        system += f"\n\nBooking record {booking_id}: {json.dumps(bookings.get(booking_id, 'not found'))}"
    return respond(system, question)


try:
    ollama("Hi", 1)
except HTTPException as error:
    print(f"WARNING: {error.detail}")

app = FastAPI(title="TravelMate AI")


class ChatRequest(BaseModel):
    message: str


@app.post("/chat")
def chat(request: ChatRequest):
    start = time.time()
    reply = answer(request.message)
    return {"reply": reply, "seconds": round(time.time() - start, 1)}


streamed = {}


def stream_model(system, question):
    key = (system, question)
    if key in streamed:
        yield streamed[key]
        return
    messages = [{"role": "system", "content": system}, {"role": "user", "content": question}]
    body = json.dumps({
        "model": OLLAMA_MODEL,
        "prompt": tokenizer.apply_chat_template(messages, add_generation_prompt=True, tokenize=False),
        "raw": True,
        "stream": True,
        "keep_alive": -1,
        "options": {"temperature": 0, "num_predict": 120, "num_ctx": 2048, "stop": ["<|im_end|>"]},
    }).encode()
    request = urllib.request.Request(OLLAMA_URL, data=body, headers={"Content-Type": "application/json"})
    reply = ""
    with urllib.request.urlopen(request, timeout=110) as response:
        for line in response:
            part = json.loads(line)
            if "error" in part:
                raise OSError(part["error"])
            token = part.get("response", "")
            reply += token
            if token:
                yield token
            if part.get("done"):
                if len(streamed) >= 128:
                    streamed.clear()
                streamed[key] = reply
                return
    raise OSError("The reply was cut off.")


@app.post("/chat/stream")
def chat_stream(request: ChatRequest):
    def events():
        start = time.time()
        try:
            result = answer(request.message, stream_model)
            for token in [result] if isinstance(result, str) else result:
                yield json.dumps({"token": token}) + "\n"
            yield json.dumps({"seconds": round(time.time() - start, 1)}) + "\n"
        except (OSError, ValueError):
            yield json.dumps({"error": "The model server is unavailable. Check that Ollama is running."}) + "\n"

    return StreamingResponse(events(), media_type="application/x-ndjson")


DIST_DIR = BASE_DIR / "frontend" / "dist"

if DIST_DIR.is_dir():
    app.mount("/assets", StaticFiles(directory=DIST_DIR / "assets"), name="assets")

    @app.get("/", include_in_schema=False)
    @app.get("/assistant", include_in_schema=False)
    @app.get("/evaluation", include_in_schema=False)
    def frontend():
        return FileResponse(DIST_DIR / "index.html")
