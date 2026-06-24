"""Standardize datasets into one JSONL with {text, label} and dedup."""
import csv
import glob
import hashlib
import json
from pathlib import Path

import pyarrow.parquet as pq

WIKI_LIMIT = 5000
TWITTER_LIMIT = 10000


def extract_llmtrace():
    """Yield {text, label} from LLMTrace_detection (English, human/ai only)."""
    for split in ("train", "valid", "test"):
        path = Path(f"dataset/llmtrace/{split}.jsonl")
        if not path.exists():
            continue
        with open(path) as f:
            for line in f:
                row = json.loads(line)
                if row.get("lang") != "eng":
                    continue
                label = row.get("label")
                if label not in ("human", "ai"):
                    continue
                text = row.get("text", "").strip()
                if text:
                    yield {"text": text, "label": label}


def extract_claude():
    """Yield {text, label: 'ai'} from claude-fable-5 traces (text blocks only)."""
    for path in sorted(glob.glob("dataset/claude/*.jsonl")):
        with open(path) as f:
            for line in f:
                row = json.loads(line)
                if row.get("type") != "assistant":
                    continue
                content = row.get("message", {}).get("content", [])
                if not isinstance(content, list):
                    continue
                for block in content:
                    if isinstance(block, dict) and block.get("type") == "text":
                        text = block.get("text", "").strip()
                        if text:
                            yield {"text": text, "label": "ai"}


def extract_mage():
    """Yield {text, label} from MAGE CSVs (0=machine/ai, 1=human)."""
    for split in ("train", "valid", "test"):
        path = Path(f"dataset/mage/{split}.csv")
        if not path.exists():
            continue
        with open(path, encoding="utf-8-sig") as f:
            for row in csv.reader(f):
                if len(row) < 2:
                    continue
                text = row[0].strip()
                label = "human" if row[1] == "1" else "ai"
                if text:
                    yield {"text": text, "label": label}


def extract_wikipedia():
    """Yield {text, label: 'human'} from a Wikipedia parquet shard (small subset)."""
    path = Path("dataset/wikipedia/20231101.en/train-00000-of-00041.parquet")
    if not path.exists():
        return
    table = pq.read_table(path, columns=["text"])
    for i, text in enumerate(table.column("text").to_pylist()):
        if i >= WIKI_LIMIT:
            break
        text = text.strip()
        if text:
            yield {"text": text, "label": "human"}


def extract_twitter():
    """Yield {text, label: 'human'} from a Twitter parquet shard (small subset)."""
    path = Path("dataset/twitter/data/train-00000-of-00041-3f49db2da17edd5a.parquet")
    if not path.exists():
        return
    table = pq.read_table(path, columns=["tweet"])
    for i, text in enumerate(table.column("tweet").to_pylist()):
        if i >= TWITTER_LIMIT:
            break
        text = text.strip()
        if text:
            yield {"text": text, "label": "human"}


def dedup(records):
    """Yield records with unique text (by hash)."""
    seen = set()
    for r in records:
        h = hashlib.md5(r["text"].encode()).hexdigest()
        if h in seen:
            continue
        seen.add(h)
        yield r


if __name__ == "__main__":
    sources = [
        extract_llmtrace(),
        extract_claude(),
        extract_mage(),
        extract_wikipedia(),
        extract_twitter(),
    ]
    records = []
    for gen in sources:
        n = len(records)
        records.extend(gen)
        print(f"  +{len(records) - n} records from {gen.__name__}")

    records = list(dedup(records))
    with open("data.jsonl", "w") as f:
        for r in records:
            f.write(json.dumps(r) + "\n")
    ai = sum(1 for r in records if r["label"] == "ai")
    human = sum(1 for r in records if r["label"] == "human")
    print(f"Wrote {len(records)} records ({ai} ai, {human} human) to data.jsonl")
