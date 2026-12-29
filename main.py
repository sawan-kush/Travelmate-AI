import json
import re
import time
from pathlib import Path

import torch
from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from peft import PeftModel
from pydantic import BaseModel
from sentence_transformers import SentenceTransformer
from transformers import AutoModelForCausalLM, AutoTokenizer

BASE_DIR = Path(__file__).parent
MODEL_ID = "Qwen/Qwen2.5-1.5B-Instruct"
ADAPTER_DIR = BASE_DIR / "travelmate-lora-adapter-v2"
SYSTEM_PROMPT = "You are TravelMate AI, a customer support agent for TravelMate, an online travel agency."

tokenizer = AutoTokenizer.from_pretrained(ADAPTER_DIR)
base_model = AutoModelForCausalLM.from_pretrained(MODEL_ID, dtype=torch.bfloat16)
model = PeftModel.from_pretrained(base_model, ADAPTER_DIR)
model = model.merge_and_unload()
model.eval()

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


def generate(system, question):
    messages = [{"role": "system", "content": system}, {"role": "user", "content": question}]
    inputs = tokenizer.apply_chat_template(messages, add_generation_prompt=True, return_tensors="pt", return_dict=True)
    with torch.inference_mode():
        output = model.generate(**inputs, max_new_tokens=120, do_sample=False, pad_token_id=tokenizer.eos_token_id)
    return tokenizer.decode(output[0][inputs["input_ids"].shape[1]:], skip_special_tokens=True).strip()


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


def flight_reply(question):
    output = generate(SYSTEM_PROMPT, question)
    match = re.search(r'"flight_no":\s*"(\w+)"', output)
    if not match:
        return output
    flight_no = match.group(1).upper()
    status = flights.get(flight_no)
    if status is None:
        return f"I couldn't find flight {flight_no}. Could you please check the flight number?"
    return f"Flight {flight_no} is {status}."


def answer(question):
    upper = question.upper()
    ids = re.findall(r"BK\d+", upper)
    if ids and re.search(r"refund|money", question, re.IGNORECASE):
        return refund_reply(ids[0])
    days = re.search(r"(\d+)\s*days?", question, re.IGNORECASE)
    if days and re.search(r"package", question, re.IGNORECASE) and re.search(r"cancel", question, re.IGNORECASE):
        return package_reply(int(days.group(1)))
    if "STATUS" in upper and re.search(r"\b(?!BK)[A-Z]{2}\d{2,4}\b", upper):
        return flight_reply(question)
    system = SYSTEM_PROMPT + "\n\nAnswer using only these policies:\n" + "\n\n".join(retrieve(question))
    for booking_id in ids:
        system += f"\n\nBooking record {booking_id}: {json.dumps(bookings.get(booking_id, 'not found'))}"
    return generate(system, question)


app = FastAPI(title="TravelMate AI")


class ChatRequest(BaseModel):
    message: str


@app.post("/chat")
def chat(request: ChatRequest):
    start = time.time()
    reply = answer(request.message)
    return {"reply": reply, "seconds": round(time.time() - start, 1)}


DIST_DIR = BASE_DIR / "frontend" / "dist"

if DIST_DIR.is_dir():
    app.mount("/assets", StaticFiles(directory=DIST_DIR / "assets"), name="assets")

    @app.get("/", include_in_schema=False)
    @app.get("/assistant", include_in_schema=False)
    @app.get("/evaluation", include_in_schema=False)
    def frontend():
        return FileResponse(DIST_DIR / "index.html")
