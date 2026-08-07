"""Train a fasttext model on the standardized data.jsonl."""
import json
import os
import random
from pathlib import Path

import fasttext

DATA_JSONL = Path(__file__).parent.parent / "data" / "data.jsonl"
MODEL_DIR = Path(__file__).parent

# github human readmes are ~0.7% of the human class; repeat them so the model
# actually learns what a human-written readme looks like (github FP fix).
GITHUB_WEIGHT = int(os.environ.get("GITHUB_WEIGHT", "20"))

random.seed(42)


def to_fasttext_line(record):
    text = record["text"].replace("\n", " ")
    return f"__label__{record['label']} {text}"


if __name__ == "__main__":
    # Stream data.jsonl to train.ft/valid.ft without loading into memory.
    train_count = 0
    valid_count = 0
    with open(DATA_JSONL) as fin, \
         open(MODEL_DIR / "train.ft", "w") as ftrain, \
         open(MODEL_DIR / "valid.ft", "w") as fvalid:
        for line in fin:
            record = json.loads(line)
            ft_line = to_fasttext_line(record)
            if random.random() < 0.9:
                copies = GITHUB_WEIGHT if record.get("source") == "github_readmes" and record["label"] == "human" else 1
                for _ in range(copies):
                    ftrain.write(ft_line + "\n")
                train_count += copies
            else:
                fvalid.write(ft_line + "\n")
                valid_count += 1

    print(f"Split: {train_count} train, {valid_count} valid")

    model = fasttext.train_supervised(
        input=str(MODEL_DIR / "train.ft"),
        epoch=25,
        lr=1.0,
        dim=100,
        bucket=100000,
        thread=8,
        wordNgrams=2,
        minCount=20,
        minn=3,
        maxn=3,
    )

    model.save_model(str(MODEL_DIR / "model.bin"))
    model.quantize(input=str(MODEL_DIR / "train.ft"), retrain=True)
    model.save_model(str(MODEL_DIR / "model.ftz"))
    print(f"Saved model.bin + model.ftz ({train_count} train, {valid_count} valid)")

    n, p, r = model.test(str(MODEL_DIR / "valid.ft"))
    print(f"Validation: P={p:.4f} R={r:.4f} ({n} samples)")
