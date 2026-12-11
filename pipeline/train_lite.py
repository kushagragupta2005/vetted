"""Vetted-Lite: a fast, fully in-browser screening model (TF-IDF + logistic regression) fused with the
red-flag rules. It is the first stage of Vetted; the AutoScientist-trained LLM is the second stage that
writes the grounded explanation.

Trains on EMSCAD train split (+ any Adaption-invented rows found in data/processed/invented_*.jsonl),
reports metrics on the EMSCAD test split and on the India-2026 challenge set, and exports
web/model/lite.json for the browser.

Usage: python3 train_lite.py [--no-invented]
"""
import glob
import json
import sys

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (average_precision_score, f1_score, precision_score, recall_score,
                             roc_auc_score)

from common import ROOT, find_flags

P = ROOT / "data" / "processed"
CH = ROOT / "data" / "challenge" / "india_2026_challenge.jsonl"
THRESH = 0.5


def load_invented():
    rows = []
    for f in sorted(glob.glob(str(P / "invented_*.jsonl"))):
        for line in open(f):
            r = json.loads(line)
            rows.append({"posting": r["posting"], "fraudulent": int(r["label"])})
    return pd.DataFrame(rows)


FLAG_IDS = [f["id"] for f in json.loads((ROOT / "rules" / "redflags.json").read_text())["flags"]]


def stack_features(p, texts):
    p = np.clip(np.asarray(p, dtype=float), 1e-6, 1 - 1e-6)
    rows = []
    for pi, t in zip(p, texts):
        hit = {f["flag"] for f in find_flags(t)}
        rows.append([np.log(pi / (1 - pi))] + [1.0 if fid in hit else 0.0 for fid in FLAG_IDS])
    return np.array(rows)


def apply_floor(risk, texts):
    """Safety policy shared with web/app.js: money, OTP/ID or mule requests are never low risk."""
    out = []
    for r, t in zip(risk, texts):
        hard = sum(1 for f in find_flags(t) if f["weight"] >= 0.75)
        out.append(max(r, 0.85 if hard >= 2 else 0.6) if hard else r)
    return np.array(out)


def fuse(p_model, text):
    keep = 1 - p_model
    for f in find_flags(text):
        keep *= 1 - f["weight"]
    return 1 - keep


def metrics(y, p, thresh=THRESH):
    yhat = (p >= thresh).astype(int)
    out = {"precision": precision_score(y, yhat, zero_division=0), "recall": recall_score(y, yhat),
           "f1": f1_score(y, yhat)}
    if len(set(y)) > 1:
        out["roc_auc"] = roc_auc_score(y, p)
        out["pr_auc"] = average_precision_score(y, p)
    return {k: round(float(v), 3) for k, v in out.items()}


def main():
    use_inv = "--no-invented" not in sys.argv
    train = pd.read_csv(P / "emscad_train.csv")[["posting", "fraudulent"]]
    test = pd.read_csv(P / "emscad_test.csv")[["posting", "fraudulent"]]
    inv = load_invented() if use_inv else pd.DataFrame()
    if len(inv):
        # Hold out 20% of invented rows as an in-domain synthetic test.
        inv = inv.drop_duplicates(subset=["posting"]).sample(frac=1, random_state=7)
        a, b = int(len(inv) * 0.7), int(len(inv) * 0.8)
        inv_train, inv_fuse, inv_test = inv.iloc[:a], inv.iloc[a:b], inv.iloc[b:]
        train = pd.concat([train, inv_train])
        print(f"+ {len(inv_train)} invented training rows ({int(inv_train.fraudulent.sum())} scam)")
    else:
        inv_fuse = inv_test = pd.DataFrame()

    vec = TfidfVectorizer(lowercase=True, ngram_range=(1, 2), min_df=3, max_features=15000,
                          sublinear_tf=True, token_pattern=r"(?u)\b\w\w+\b")
    X = vec.fit_transform(train.posting)
    clf = LogisticRegression(C=4.0, class_weight="balanced", max_iter=3000)
    clf.fit(X, train.fraudulent)

    # Learned fusion (stacking): fit on rows neither the text model nor the rules were tuned on.
    val = pd.read_csv(P / "emscad_val.csv")[["posting", "fraudulent"]]
    fuse_df = pd.concat([val, inv_fuse]) if len(inv_fuse) else val
    stack = LogisticRegression(C=1.0, max_iter=2000)
    stack.fit(stack_features(clf.predict_proba(vec.transform(fuse_df.posting))[:, 1], fuse_df.posting), fuse_df.fraudulent)
    fusion = {"bias": float(stack.intercept_[0]), "w_lite_logit": float(stack.coef_[0][0]),
              "w_flags": {fid: round(float(w), 4) for fid, w in zip(FLAG_IDS, stack.coef_[0][1:])}}
    print("learned fusion:", json.dumps(fusion))

    ch = pd.DataFrame([json.loads(l) for l in open(CH)])
    report = {"train_rows": int(len(train)), "invented_rows_used": int(len(inv) - len(inv_test)) if len(inv) else 0}
    sets = [("emscad_test", test.posting, test.fraudulent.values),
            ("india_2026_challenge", ch.text, ch.label.values)]
    held = [json.loads(l) for f in sorted(glob.glob(str(P / "heldout_*.jsonl"))) for l in open(f)]
    if held:  # independent Invent-a-Dataset test sets, never used for training anything
        hd = pd.DataFrame(held)
        sets.append(("invented_heldout", hd.posting, hd.label.values))
    elif len(inv_test):
        sets.append(("invented_heldout", inv_test.posting, inv_test.fraudulent.values))
    for name, texts, y in sets:
        p = clf.predict_proba(vec.transform(texts))[:, 1]
        rules = np.array([fuse(0.0, t) for t in texts])
        fused = stack.predict_proba(stack_features(p, texts))[:, 1]
        floored = apply_floor(fused, texts)  # ablation only: rule floor (removed from the product)
        report[name] = {"n": int(len(y)), "positives": int(y.sum()),
                        "lite_model": metrics(y, p), "rules_only": metrics(y, rules), "vetted_lite_fused": metrics(y, fused), "ablation_with_rule_floor": metrics(y, floored)}
        if name == "india_2026_challenge":
            report[name]["caveat"] = "written by the same team that wrote the rules; rules scores here are optimistic"
    print(json.dumps(report, indent=2))
    tag = "with_invented" if len(inv) else "emscad_only"
    (ROOT / "results").mkdir(exist_ok=True)
    (ROOT / "results" / f"lite_metrics_{tag}.json").write_text(json.dumps(report, indent=2))

    # Export for the browser. JS re-implements the same tokenizer + sublinear tf + l2 norm.
    vocab = vec.vocabulary_
    terms = [None] * len(vocab)
    for t, i in vocab.items():
        terms[i] = t
    export = {"version": tag, "terms": terms, "idf": [round(float(v), 4) for v in vec.idf_],
              "coef": [round(float(v), 4) for v in clf.coef_[0]], "intercept": float(clf.intercept_[0]),
              "fusion": fusion, "metrics": report}
    out = ROOT / "web" / "model"
    out.mkdir(parents=True, exist_ok=True)
    (out / "lite.json").write_text(json.dumps(export, separators=(",", ":"), ensure_ascii=False))
    top = np.argsort(clf.coef_[0])
    print("top scam terms:", [terms[i] for i in top[-25:]][::-1])
    print("top legit terms:", [terms[i] for i in top[:15]])


if __name__ == "__main__":
    main()
