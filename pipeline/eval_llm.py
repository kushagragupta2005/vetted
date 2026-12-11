"""Evaluate Vetted-LM (or the untrained base model, for the before/after comparison) on:
  - EMSCAD held-out test (data/processed/vetted_eval_test.jsonl)
  - Modern India set (data/challenge/india_2026_challenge.jsonl)
Metrics: verdict precision/recall/F1 (scam = likely_scam or suspicious), JSON validity, and
evidence grounding rate (share of quoted evidence that appears verbatim in the posting).

  VETTED_LM_MODEL=<trained id> python3 eval_llm.py --name vetted-lm --limit 200
  VETTED_LM_MODEL=<base id>    python3 eval_llm.py --name base-model --limit 200
"""
import argparse
import json
import random
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from server.vetted_lm import analyze  # noqa: E402


def load(limit, heldout_limit=None):
    rows = [json.loads(l) for l in open(ROOT / "data/processed/vetted_eval_test.jsonl")]
    random.Random(1).shuffle(rows)
    pos = [r for r in rows if r["label"] == 1][: limit // 5]
    neg = [r for r in rows if r["label"] == 0][: limit - len(pos)]
    ch = [{"posting": r["text"], "label": r["label"], "source": "india_2026"}
          for r in map(json.loads, open(ROOT / "data/challenge/india_2026_challenge.jsonl"))]
    held = []
    for f in sorted((ROOT / "data/processed").glob("heldout_*.jsonl")):
        part = [{"posting": r["posting"], "label": r["label"], "source": "adaption_heldout"} for r in map(json.loads, open(f))]
        random.Random(2).shuffle(part)
        held += part[: heldout_limit // 2] if heldout_limit is not None else part
    return [dict(r, source="emscad_test") for r in pos + neg] + ch + held


def score(rows):
    tp = sum(1 for r in rows if r["pred"] == 1 and r["label"] == 1)
    fp = sum(1 for r in rows if r["pred"] == 1 and r["label"] == 0)
    fn = sum(1 for r in rows if r["pred"] == 0 and r["label"] == 1)
    p = tp / (tp + fp) if tp + fp else 0
    rc = tp / (tp + fn) if tp + fn else 0
    quotes = [f["grounded"] for r in rows for f in (r["out"].get("red_flags") or []) if "grounded" in f]
    return {"n": len(rows), "precision": round(p, 3), "recall": round(rc, 3),
            "f1": round(2 * p * rc / (p + rc), 3) if p + rc else 0,
            "valid_json": round(sum(r["out"].get("valid_json", False) for r in rows) / len(rows), 3),
            "evidence_grounding": round(sum(quotes) / len(quotes), 3) if quotes else None}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", required=True)
    ap.add_argument("--limit", type=int, default=200)
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--heldout-limit", type=int, default=None, help="cap the Adaption held-out set (half scams, half legit)")
    a = ap.parse_args()
    rows = load(a.limit, a.heldout_limit)

    def one(r):
        try:
            out = analyze(r["posting"])
        except Exception as e:  # keep going; a failed call counts as invalid output
            out = {"valid_json": False, "error": str(e)}
        r["out"] = out
        r["pred"] = int(out.get("verdict") in ("likely_scam", "suspicious"))
        return r

    with ThreadPoolExecutor(a.workers) as ex:
        rows = list(ex.map(one, rows))
    report = {s: score([r for r in rows if r["source"] == s]) for s in ("emscad_test", "india_2026", "adaption_heldout") if any(r["source"] == s for r in rows)}
    print(json.dumps(report, indent=2))
    (ROOT / "results").mkdir(exist_ok=True)
    (ROOT / "results" / f"llm_eval_{a.name}.json").write_text(json.dumps(report, indent=2))
    with open(ROOT / "results" / f"llm_eval_{a.name}_predictions.jsonl", "w") as fh:
        for r in rows:
            fh.write(json.dumps({k: r[k] for k in ("source", "label", "pred", "out")}, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
