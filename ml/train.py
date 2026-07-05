"""Train a fasttext model on the standardized data.jsonl."""
import json
import random

import fasttext

random.seed(42)


def to_fasttext_line(record):
    text = record["text"].replace("\n", " ")
    return f"__label__{record['label']} {text}"


if __name__ == "__main__":
    # Stream data.jsonl to train.ft/valid.ft without loading into memory.
    train_count = 0
    valid_count = 0
    with open("data.jsonl") as fin, \
         open("train.ft", "w") as ftrain, \
         open("valid.ft", "w") as fvalid:
        for line in fin:
            record = json.loads(line)
            ft_line = to_fasttext_line(record)
            if random.random() < 0.9:
                ftrain.write(ft_line + "\n")
                train_count += 1
            else:
                fvalid.write(ft_line + "\n")
                valid_count += 1

    print(f"Split: {train_count} train, {valid_count} valid")

    model = fasttext.train_supervised(
        input="train.ft",
        epoch=25,
        lr=1.0,
        wordNgrams=2,
        dim=50,
        minn=3,
        maxn=3,
        bucket=50000,
        thread=8,
        verbose=2,
    )

    model.save_model("model.bin")
    model.quantize(input="train.ft", retrain=True)
    model.save_model("model.ftz")
    print(f"Saved model.bin + model.ftz ({train_count} train, {valid_count} valid)")

    n, p, r = model.test("valid.ft")
    print(f"Validation: P={p:.4f} R={r:.4f} ({n} samples)")
