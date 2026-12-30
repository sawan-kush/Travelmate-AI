# TravelMate AI

A customer support assistant for TravelMate, a fictional online travel agency. It answers questions about flights, hotels, baggage and holiday packages using a fine-tuned language model that runs locally on a CPU.

## Features

- **Fine-tuned model:** Qwen2.5-1.5B-Instruct trained with QLoRA on travel support conversations
- **Retrieval (RAG):** the two most relevant sections of `policies.md` are added to each policy question
- **Rules in code:** refund calculations, flight status and greetings are answered without the model
- **Streaming replies:** model answers appear as they are generated
- **Web app:** landing page, chat assistant and evaluation page

## Architecture

```mermaid
flowchart LR
    U[React app] -->|POST /chat/stream| A[FastAPI]
    A --> R{Router}
    R -->|refunds, flight status, greetings| C[Python rules]
    R -->|everything else| E[MiniLM retrieval]
    E --> M[Fine-tuned Qwen2.5 in Ollama, 8-bit]
    C --> U
    M --> U
```

## Tech stack

| Layer | Tools |
| --- | --- |
| Training | Transformers, PEFT, QLoRA, Google Colab (T4) |
| Retrieval | sentence-transformers (all-MiniLM-L6-v2) |
| Serving | FastAPI, Ollama, llama.cpp (GGUF conversion) |
| Frontend | React, TypeScript, Vite, Tailwind CSS |

## Training

The data was generated with Gemini from hand-written seed chats and policies, then cleaned and split.

1. **First adapter:** LoRA rank 16, 2 epochs. It learned the tone and tool-call format but still got policy facts wrong.
2. **Retrained adapter:** added examples with the policy text in the system prompt (828 training and 53 validation examples, max length 1024). Training loss 0.48, validation loss 0.49.

## Evaluation

| Test | Measure | Base | Fine-tuned |
| --- | --- | --- | --- |
| First adapter, 39 examples | ROUGE-L | 0.234 | 0.72 |
| First adapter, 39 examples | Clean answers | 0/39 | 35/39 |
| Retrained adapter with RAG, 5 policy questions | Correct answers | 1/5 | 4/5 |

"Clean answers" were checked by hand against the policies. These tests are small and were run before conversion to 8-bit GGUF.

## Getting started

**Requirements:** Python 3.12, Node.js, Git, [Ollama](https://ollama.com/download), 8 GB RAM.

The LoRA adapter is not included in this repository. Place it in `travelmate-lora-adapter-v2/` in the project root.

```powershell
git clone https://github.com/sawan-kush/Travelmate-AI.git
cd Travelmate-AI
python -m venv .venv
.venv\Scripts\activate
pip install torch transformers peft sentence-transformers fastapi uvicorn sentencepiece
python export_model.py
cd frontend
npm install
npm run build
cd ..
uvicorn main:app
```

Open http://127.0.0.1:8000. `export_model.py` is needed only once.

## API

| Endpoint | Response |
| --- | --- |
| `POST /chat` | `{"reply": "...", "seconds": 1.2}` |
| `POST /chat/stream` | One JSON object per line: `token`, then `seconds`, or `error` |

Request body for both: `{"message": "DL456 status"}`

## Limitations

- No conversation memory: each message is answered on its own.
- Sample data only: booking `BK9876`, flights `DL456` and `SQ421`.
- The small model can give wrong answers, so it is not suitable for real customers.

## Author

**Sawan Kushwah**, B.Tech Computer Science (AI & ML), IPS Academy Indore
