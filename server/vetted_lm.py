"""Inference for Vetted-LM, the model trained with Adaption AutoScientist.

Two backends, picked with VETTED_BACKEND:
  adaption  -> call the trained model through Adaption's chat completions API
               (VETTED_LM_MODEL = model id shown by `client.models.list()` after training/deploy)
  hf        -> load the exported weights locally with transformers (+ peft if it is a LoRA adapter)
               (VETTED_BASE = base model repo, VETTED_ADAPTER = path or HF repo of the exported adapter)
"""
import json
import os
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pipeline"))
from common import INSTRUCTION  # noqa: E402

BACKEND = os.environ.get("VETTED_BACKEND", "adaption")
_hf = {}


def _prompt(posting):
    return f"{INSTRUCTION}\n\nPOSTING:\n{posting.strip()[:2400]}"


def _generate_adaption(prompt):
    from adaption import Adaption
    c = _hf.setdefault("client", Adaption(timeout=90))
    r = c.chat.completions.create(model=os.environ["VETTED_LM_MODEL"],
                                  messages=[{"role": "user", "content": prompt}])
    return r.choices[0].message.content


def _generate_hf(prompt):
    if "model" not in _hf:
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer
        base = os.environ["VETTED_BASE"]
        tok = AutoTokenizer.from_pretrained(base)
        dev = "mps" if torch.backends.mps.is_available() else ("cuda" if torch.cuda.is_available() else "cpu")
        dtype = torch.float32 if dev == "cpu" else torch.float16
        model = AutoModelForCausalLM.from_pretrained(base, torch_dtype=dtype).to(dev)
        adapter = os.environ.get("VETTED_ADAPTER")
        if adapter:
            from peft import PeftModel
            model = PeftModel.from_pretrained(model, adapter)
        model.eval()
        _hf.update(model=model, tok=tok)
    tok, model = _hf["tok"], _hf["model"]
    msgs = [{"role": "user", "content": prompt}]
    text = tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True) if tok.chat_template else prompt
    ids = tok(text, return_tensors="pt").to(model.device)
    out = model.generate(**ids, max_new_tokens=450, do_sample=False)
    return tok.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=True)


def parse(raw, posting):
    """Parse the model's JSON and check each quote against the posting (grounding)."""
    m = re.search(r"\{.*\}", raw or "", re.S)
    if not m:
        return {"valid_json": False, "raw": raw}
    try:
        j = json.loads(m.group(0))
    except json.JSONDecodeError:
        return {"valid_json": False, "raw": raw}
    low = posting.lower()
    for f in j.get("red_flags", []) or []:
        ev = (f.get("evidence") or "").strip().strip('"“”')
        f["grounded"] = ev == "(not provided in the posting)" or (len(ev) > 3 and ev.lower() in low)
    j["valid_json"] = True
    return j


def analyze(posting):
    t0 = time.time()
    raw = (_generate_hf if BACKEND == "hf" else _generate_adaption)(_prompt(posting))
    out = parse(raw, posting)
    out["latency_ms"] = int((time.time() - t0) * 1000)
    out["model"] = os.environ.get("VETTED_LM_MODEL") or os.environ.get("VETTED_ADAPTER") or "vetted-lm"
    return out
