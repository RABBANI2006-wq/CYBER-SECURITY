"""Train the ML phishing classifier.

Accepted CSV formats (auto-detected):
  1. subject, body, label                 (our synthetic set, Kaggle per-source files)
  2. text_combined, label                 (Kaggle "Phishing Email Dataset" combined file)
  3. Email Text, Email Type               (Kaggle "Phishing_Email.csv")
Labels may be 1/0, phishing/legitimate, spam/ham or "Phishing Email"/"Safe Email".

Steps: load -> clean -> remove duplicates BEFORE splitting -> stratified
70/15/15 split -> TF-IDF + logistic regression -> metrics -> save model.

Usage:
  python train_classifier.py --data data/phishing_email.csv
  python train_classifier.py --data data/synthetic_dev_set.csv --synthetic
"""
from __future__ import annotations

import argparse
import json
from datetime import datetime
from pathlib import Path

import joblib
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_score, recall_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

from phishguard.classifier import MODEL_PATH, clean_text

PHISH_LABELS = {"1", "phishing", "phish", "spam", "phishing email", "malicious", "true"}


def load(path: Path) -> pd.DataFrame:
    df = pd.read_csv(path)
    cols = {c.lower().strip(): c for c in df.columns}
    if "text_combined" in cols:
        text = df[cols["text_combined"]].astype(str)
        label = df[cols["label"]]
    elif "email text" in cols:
        text = df[cols["email text"]].astype(str)
        label = df[cols["email type"]]
    elif "body" in cols:
        subj = df[cols["subject"]].fillna("").astype(str) if "subject" in cols else ""
        text = subj + " " + df[cols["body"]].fillna("").astype(str)
        label = df[cols["label"]]
    else:
        raise SystemExit(f"Unrecognised columns: {list(df.columns)}")
    out = pd.DataFrame({"text": text.map(clean_text),
                        "y": label.astype(str).str.strip().str.lower().isin(PHISH_LABELS).astype(int)})
    return out[out.text.str.len() > 0]


def metrics(y, p) -> dict:
    tn, fp, fn, tp = confusion_matrix(y, p, labels=[0, 1]).ravel()
    return {"accuracy": round(accuracy_score(y, p), 4), "precision": round(precision_score(y, p, zero_division=0), 4),
            "recall": round(recall_score(y, p, zero_division=0), 4), "f1": round(f1_score(y, p, zero_division=0), 4),
            "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)}}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True, type=Path)
    ap.add_argument("--synthetic", action="store_true", help="mark the model as a development-only demo model")
    ap.add_argument("--max-rows", type=int, default=60000, help="cap rows per class for speed")
    args = ap.parse_args()

    df = load(args.data)
    n_raw = len(df)
    df = df.drop_duplicates("text")                      # dedupe BEFORE splitting
    df = pd.concat([g.sample(min(len(g), args.max_rows), random_state=42) for _, g in df.groupby("y")])
    print(f"Loaded {n_raw} rows -> {len(df)} after de-duplication/balancing "
          f"({int(df.y.sum())} phishing, {int((1 - df.y).sum())} legitimate)")

    train, rest = train_test_split(df, test_size=0.30, stratify=df.y, random_state=42)
    val, test = train_test_split(rest, test_size=0.50, stratify=rest.y, random_state=42)

    model = Pipeline([
        ("tfidf", TfidfVectorizer(ngram_range=(1, 2), min_df=2, max_features=50000, sublinear_tf=True)),
        ("clf", LogisticRegression(max_iter=2000, class_weight="balanced")),
    ])
    model.fit(train.text, train.y)

    report = {"validation": metrics(val.y, model.predict(val.text)),
              "test": metrics(test.y, model.predict(test.text))}
    meta = {"trained_at": datetime.now().isoformat(timespec="seconds"), "data": args.data.name,
            "rows": {"train": len(train), "val": len(val), "test": len(test)},
            "synthetic_demo_model": args.synthetic, **report}
    MODEL_PATH.parent.mkdir(exist_ok=True)
    joblib.dump({"model": model, "meta": meta}, MODEL_PATH)
    Path("outputs").mkdir(exist_ok=True)
    Path("outputs/classifier_metrics.json").write_text(json.dumps(meta, indent=2))
    print(json.dumps(report, indent=2))
    if args.synthetic:
        print("\nNOTE: trained on the synthetic development set - scores are NOT meaningful. "
              "Retrain on real emails (Kaggle combined dataset) before reporting results.")
    print(f"Saved model -> {MODEL_PATH}")


if __name__ == "__main__":
    main()
