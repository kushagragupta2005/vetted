"""Run Vetted-LM on the five example postings in web/app.js and save the outputs to
web/model/lm_examples.json, so the static demo can show real model output even when no live
model server is connected. Outputs are stored exactly as the model produced them, plus the
per-quote grounding check.

  VETTED_BACKEND=hf VETTED_BASE=<base repo> VETTED_ADAPTER=<adapter dir> python3 record_examples.py
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from server.vetted_lm import analyze  # noqa: E402

src = (ROOT / "web" / "app.js").read_text()
block = src[src.index("const SAMPLES = ["):src.index("];", src.index("const SAMPLES = ["))]
samples = [json.loads(m) for m in re.findall(r'^\s*("(?:[^"\\]|\\.)*"),?\s*$', block, re.M)]
assert len(samples) == 5, f"expected 5 samples, found {len(samples)}"

out = []
for s in samples:
    r = analyze(s)
    print(json.dumps({"verdict": r.get("verdict"), "risk": r.get("risk_score"), "flags": [f.get("flag") for f in r.get("red_flags", [])]}))
    out.append({"posting": s, "output": r})
(ROOT / "web" / "model" / "lm_examples.json").write_text(json.dumps(out, indent=1, ensure_ascii=False))
print("saved", len(out))
