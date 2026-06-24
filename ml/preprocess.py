"""Standardize datasets into one JSONL with {text, label} and dedup."""
import glob
import hashlib
import json
from pathlib import Path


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
    records = list(extract_llmtrace()) + list(extract_claude())
    records = list(dedup(records))
    with open("data.jsonl", "w") as f:
        for r in records:
            f.write(json.dumps(r) + "\n")
    ai = sum(1 for r in records if r["label"] == "ai")
    human = sum(1 for r in records if r["label"] == "human")
    print(f"Wrote {len(records)} records ({ai} ai, {human} human) to data.jsonl")
