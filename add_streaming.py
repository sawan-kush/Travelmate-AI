from pathlib import Path

ROOT = Path(__file__).parent
files = {}


def sub(name, old, new):
    if name not in files:
        files[name] = (ROOT / name).read_text(encoding="utf-8")
    if files[name].count(old) != 1:
        raise SystemExit(f"Nothing changed: {name} is different from what was expected, or streaming is already added.")
    files[name] = files[name].replace(old, new)


sub("main.py", "from fastapi.responses import FileResponse\n", "from fastapi.responses import FileResponse, StreamingResponse\n")
sub("main.py", "def answer(question):\n", "def answer(question, respond=generate):\n")
sub("main.py", "    return generate(system, question)\n", "    return respond(system, question)\n")
sub("main.py", "DIST_DIR = BASE_DIR", r'''streamed = {}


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


DIST_DIR = BASE_DIR''')

chat = "frontend/src/useChat.ts"
sub(chat, "  | { status: 'pending' }\n", "  | { status: 'pending'; partial?: string }\n")
files[chat] = files[chat][:files[chat].index("async function postChat")] + '''async function postChat(message: string, signal: AbortSignal, onText: (text: string) => void) {
  const response = await fetch('/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
    signal,
  })
  if (!response.ok || !response.body) throw new Error(`The server returned error ${response.status}.`)
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  let reply = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) throw new Error('The reply was cut off.')
    const lines = (buffer + value).split('\\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      const event = JSON.parse(line) as { token?: string; seconds?: number; error?: string }
      if (event.error) throw new Error(event.error)
      if (event.token) onText((reply += event.token))
      if (typeof event.seconds === 'number') return { reply: reply.trim(), seconds: event.seconds }
    }
  }
}

''' + files[chat][files[chat].index("export function useChat"):]
sub(chat, "const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)", "let timer = setTimeout(() => controller.abort(), TIMEOUT_MS)")
sub(chat, "      update({ ...base, status: 'done', ...(await postChat(question, controller.signal)) })\n", '''      const result = await postChat(question, controller.signal, (partial) => {
        clearTimeout(timer)
        timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
        update({ ...base, status: 'pending', partial })
      })
      update({ ...base, status: 'done', ...result })
''')

sub("frontend/src/Assistant.tsx", "{item.status === 'pending' && <Waiting since={item.startedAt} />}", '''{item.status === 'pending' && (item.partial
                  ? <p className="whitespace-pre-wrap">{item.partial}<span aria-hidden className="dot ml-1 inline-block">▍</span></p>
                  : <Waiting since={item.startedAt} />)}''')
sub("frontend/vite.config.ts", "'^/chat$': api", "'^/chat(/stream)?$': api")

for name, content in files.items():
    (ROOT / name).write_text(content, encoding="utf-8")
print("Streaming added:", ", ".join(files))
