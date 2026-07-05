"""Fine-tune MiniLM for AI text detection and export to ONNX."""
import json
import random
from pathlib import Path

import numpy as np
import torch
from transformers import (
    AutoModelForSequenceClassification,
    AutoTokenizer,
    EarlyStoppingCallback,
    Trainer,
    TrainingArguments,
)
from torch.utils.data import Dataset

DATA_JSONL = Path(__file__).parent.parent / "data" / "data.jsonl"
MODEL_DIR = Path(__file__).parent

MODEL_NAME = "nreimers/MiniLM-L6-H384-uncased"
MAX_LEN = 256
BATCH_SIZE = 16
EPOCHS = 10
LR = 2e-5

random.seed(42)


class TextDataset(Dataset):
    def __init__(self, records, tokenizer, max_len):
        self.records = records
        self.tokenizer = tokenizer
        self.max_len = max_len

    def __len__(self):
        return len(self.records)

    def __getitem__(self, idx):
        r = self.records[idx]
        enc = self.tokenizer(
            r["text"],
            truncation=True,
            max_length=self.max_len,
            padding="max_length",
            return_tensors="pt",
        )
        return {
            "input_ids": enc["input_ids"].squeeze(0),
            "attention_mask": enc["attention_mask"].squeeze(0),
            "labels": torch.tensor(1 if r["label"] == "ai" else 0, dtype=torch.long),
        }


def load_data():
    records = []
    with open(DATA_JSONL) as f:
        for line in f:
            records.append(json.loads(line))
    random.shuffle(records)
    split = int(len(records) * 0.9)
    return records[:split], records[split:]


def export_onnx(model, tokenizer, out_dir=None):
    import os
    out_dir = out_dir or MODEL_DIR / "model_onnx"
    import os
    os.makedirs(out_dir, exist_ok=True)
    model.eval()

    dummy = tokenizer(
        "sample text",
        truncation=True,
        max_length=MAX_LEN,
        padding="max_length",
        return_tensors="pt",
    )

    torch.onnx.export(
        model,
        (dummy["input_ids"], dummy["attention_mask"]),
        f"{out_dir}/model.onnx",
        input_names=["input_ids", "attention_mask"],
        output_names=["logits"],
        dynamic_axes={
            "input_ids": {0: "batch"},
            "attention_mask": {0: "batch"},
            "logits": {0: "batch"},
        },
        opset_version=14,
    )
    tokenizer.save_pretrained(out_dir)
    print(f"Exported ONNX model to {out_dir}/")


if __name__ == "__main__":
    print("Loading data...")
    train_records, valid_records = load_data()
    print(f"  {len(train_records)} train, {len(valid_records)} valid")

    tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME)
    model = AutoModelForSequenceClassification.from_pretrained(
        MODEL_NAME, num_labels=2
    )

    train_ds = TextDataset(train_records, tokenizer, MAX_LEN)
    valid_ds = TextDataset(valid_records, tokenizer, MAX_LEN)

    args = TrainingArguments(
        output_dir=str(MODEL_DIR / "checkpoints"),
        num_train_epochs=EPOCHS,
        per_device_train_batch_size=BATCH_SIZE,
        per_device_eval_batch_size=BATCH_SIZE,
        learning_rate=LR,
        warmup_ratio=0.1,
        logging_steps=100,
        eval_strategy="steps",
        eval_steps=500,
        save_strategy="steps",
        save_steps=500,
        load_best_model_at_end=True,
        metric_for_best_model="f1",
        report_to="none",
    )

    def compute_metrics(eval_pred):
        logits, labels = eval_pred
        preds = np.argmax(logits, axis=-1)
        tp = ((preds == 1) & (labels == 1)).sum()
        fp = ((preds == 1) & (labels == 0)).sum()
        fn = ((preds == 0) & (labels == 1)).sum()
        precision = tp / (tp + fp) if (tp + fp) > 0 else 0
        recall = tp / (tp + fp) if (tp + fp) > 0 else 0
        f1 = 2 * precision * recall / (precision + recall) if (precision + recall) > 0 else 0
        return {"precision": precision, "recall": recall, "f1": f1}

    trainer = Trainer(
        model=model,
        args=args,
        train_dataset=train_ds,
        eval_dataset=valid_ds,
        compute_metrics=compute_metrics,
        callbacks=[EarlyStoppingCallback(early_stopping_patience=3)],
    )

    print("Training...")
    trainer.train()

    print("Evaluating...")
    metrics = trainer.evaluate()
    print(f"  {metrics}")

    print("Exporting ONNX...")
    export_onnx(model, tokenizer)

    model.save_pretrained(str(MODEL_DIR / "model_minilm"))
    tokenizer.save_pretrained(str(MODEL_DIR / "model_minilm"))
    print("Done. Saved to model_minilm/ and model_onnx/")
