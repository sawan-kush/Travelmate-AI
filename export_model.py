import json
import subprocess
import sys
from pathlib import Path

import torch
from peft import PeftModel
from transformers import AutoModelForCausalLM, AutoTokenizer

BASE_DIR = Path(__file__).parent
ADAPTER_DIR = BASE_DIR / "travelmate-lora-adapter-v2"
MERGED_DIR = BASE_DIR / "merged-model"

model = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-1.5B-Instruct", dtype=torch.float16)
model = PeftModel.from_pretrained(model, ADAPTER_DIR).merge_and_unload()
model.save_pretrained(MERGED_DIR)
AutoTokenizer.from_pretrained(ADAPTER_DIR).save_pretrained(MERGED_DIR)

config_path = MERGED_DIR / "config.json"
config = json.loads(config_path.read_text(encoding="utf-8"))
config.setdefault("rope_theta", 1000000.0)
config.setdefault("torch_dtype", "float16")
config_path.write_text(json.dumps(config, indent=2), encoding="utf-8")
del model

LLAMA_DIR = BASE_DIR / "llama.cpp"
if not LLAMA_DIR.is_dir():
    subprocess.run(["git", "clone", "--depth", "1", "https://github.com/ggml-org/llama.cpp", str(LLAMA_DIR)], check=True)
subprocess.run([sys.executable, str(LLAMA_DIR / "convert_hf_to_gguf.py"), str(MERGED_DIR), "--outfile", str(BASE_DIR / "travelmate-q8.gguf"), "--outtype", "q8_0"], check=True)

modelfile = BASE_DIR / "Modelfile"
modelfile.write_text('FROM ./travelmate-q8.gguf\nPARAMETER stop "<|im_end|>"\n', encoding="utf-8")
subprocess.run(["ollama", "create", "travelmate", "-f", str(modelfile)], check=True, cwd=BASE_DIR)
print("Done. Model 'travelmate' is ready.")
