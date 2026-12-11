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
        inv = inv.sample(frac=1, random_state=7)
        cut = int(len(inv) * 0.8)
        inv_train, inv_test = inv.iloc[:cut], inv.iloc[cut:]
        train = pd.concat([train, inv_train])
        print(f"+ {len(inv_train)} invented training rows ({int(inv_train.fraudulent.sum())} scam)")
    else:
        inv_test = pd.DataFrame()

    vec = TfidfVectorizer(lowercase=True, ngram_range=(1, 2), min_df=3, max_features=15000,
                          sublinear_tf=True, token_pattern=r"(?u)\b\w\w+\b")
    X = vec.fit_transform(train.posting)
    clf = LogisticRegression(C=4.0, class_weight="balanced", max_iter=3000)
    clf.fit(X, train.fraudulent)

    ch = pd.DataFrame([json.loads(l) for l in open(CH)])
    report = {"train_rows": int(len(train)), "invented_rows_used": int(len(inv) - len(inv_test)) if len(inv) else 0}
    sets = [("emscad_test", test.posting, test.fraudulent.values),
            ("india_2026_challenge", ch.text, ch.label.values)]
    if len(inv_test):
        sets.append(("invented_heldout", inv_test.posting, inv_test.fraudulent.values))
    for name, texts, y in sets:
        p = clf.predict_proba(vec.transform(texts))[:, 1]
        rules = np.array([fuse(0.0, t) for t in texts])
        fused = np.array([fuse(pi, t) for pi, t in zip(p, texts)])
        report[name] = {"n": int(len(y)), "positives": int(y.sum()),
                        "lite_model": metrics(y, p), "rules_only": metrics(y, rules), "vetted_lite_fused": metrics(y, fused)}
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
              "metrics": report}
    out = ROOT / "web" / "model"
    out.mkdir(parents=True, exist_ok=True)
    (out / "lite.json").write_text(json.dumps(export, separators=(",", ":"), ensure_ascii=False))
    top = np.argsort(clf.coef_[0])
    print("top scam terms:", [terms[i] for i in top[-25:]][::-1])
    print("top legit terms:", [terms[i] for i in top[:15]])


if __name__ == "__main__":
    main()
