"""Step 1: clean EMSCAD, make leak-free splits, and write the instruction dataset that goes to
Adaption (Adaptive Data -> AutoScientist).

Outputs (data/processed/):
  emscad_{train,val,test}.csv          cleaned rows with the original label
  vetted_emscad_instruct_train.jsonl   prompt/completion rows for Adaption (balanced subsample)
  vetted_eval_test.jsonl               held-out prompts + gold labels for evaluating any model
"""
import json
import random

import pandas as pd
from sklearn.model_selection import train_test_split

from common import ROOT, INSTRUCTION, find_flags, find_safe, meta_flags, format_posting, build_completion

RAW = ROOT / "data" / "raw" / "emscad.csv"
OUT = ROOT / "data" / "processed"
OUT.mkdir(parents=True, exist_ok=True)
SEED = 13


def main():
    df = pd.read_csv(RAW)
    df["posting"] = [format_posting(r) for r in df.to_dict("records")]
    # EMSCAD has many near-identical reposts; dedupe on the text so test rows never appear in train.
    before = len(df)
    df = df.drop_duplicates(subset=["posting"]).reset_index(drop=True)
    print(f"deduped {before} -> {len(df)} rows; fraud={int(df.fraudulent.sum())}")

    train, rest = train_test_split(df, test_size=0.30, stratify=df.fraudulent, random_state=SEED)
    val, test = train_test_split(rest, test_size=0.50, stratify=rest.fraudulent, random_state=SEED)
    for name, part in [("train", train), ("val", val), ("test", test)]:
        part.to_csv(OUT / f"emscad_{name}.csv", index=False)
        print(name, len(part), "fraud", int(part.fraudulent.sum()))

    # Balanced instruction set: every fraud row in train + 3x legit (LLM training budget friendly).
    rng = random.Random(SEED)
    fraud = train[train.fraudulent == 1]
    legit = train[train.fraudulent == 0].sample(n=min(len(fraud) * 3, (train.fraudulent == 0).sum()), random_state=SEED)
    rows = pd.concat([fraud, legit]).sample(frac=1, random_state=SEED)

    n_with_text_flags = 0
    with open(OUT / "vetted_emscad_instruct_train.jsonl", "w") as fh:
        for r in rows.to_dict("records"):
            text = r["posting"]
            flags = find_flags(text)
            metas = meta_flags(r) if r["fraudulent"] == 1 else []
            n_with_text_flags += bool(flags) and r["fraudulent"] == 1
            comp = build_completion(int(r["fraudulent"]), flags, metas, find_safe(text))
            fh.write(json.dumps({
                "prompt": f"{INSTRUCTION}\n\nPOSTING:\n{text}",
                "completion": json.dumps(comp, ensure_ascii=False),
                "label": int(r["fraudulent"]),
                "source": "emscad",
            }, ensure_ascii=False) + "\n")
    print(f"instruction rows: {len(rows)} (fraud {len(fraud)}); fraud rows with text-pattern flags: {n_with_text_flags}")

    # Held-out eval prompts: all test fraud + 4x legit, stratified sample to keep LLM eval affordable.
    tf = test[test.fraudulent == 1]
    tl = test[test.fraudulent == 0].sample(n=len(tf) * 4, random_state=SEED)
    with open(OUT / "vetted_eval_test.jsonl", "w") as fh:
        for r in pd.concat([tf, tl]).to_dict("records"):
            fh.write(json.dumps({"id": int(r["job_id"]), "prompt": f"{INSTRUCTION}\n\nPOSTING:\n{r['posting']}",
                                 "posting": r["posting"], "label": int(r["fraudulent"]), "source": "emscad_test"}) + "\n")
    print("eval rows:", len(tf) + len(tl))


if __name__ == "__main__":
    main()
