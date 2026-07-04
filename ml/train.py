"""Train a fasttext model on the standardized data.jsonl."""
import json
import random

import fasttext

random.seed(42)


def to_fasttext_line(record):
    text = record["text"].replace("\n", " ")
    return f"__label__{record['label']} {text}"


if __name__ == "__main__":
    with open("data.jsonl") as f:
        records = [json.loads(line) for line in f]

    random.shuffle(records)
    split = int(len(records) * 0.9)
    train, valid = records[:split], records[split:]

    for name, data in (("train.ft", train), ("valid.ft", valid)):
        with open(name, "w") as f:
            for r in data:
                f.write(to_fasttext_line(r) + "\n")

    model = fasttext.train_supervised(
        input="train.ft",
        epoch=25,
        lr=1.0,
        wordNgrams=2,
        dim=100,
        minn=3,
        maxn=6,
        verbose=2,
    )

    model.save_model("model.bin")
    model.quantize(input="train.ft", retrain=True)
    model.save_model("model.ftz")
    print(f"Saved model.bin + model.ftz ({len(train)} train, {len(valid)} valid)")

    n, p, r = model.test("valid.ft")
    print(f"Validation: P={p:.4f} R={r:.4f} ({n} samples)")
