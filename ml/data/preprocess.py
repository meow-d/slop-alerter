"""Standardize datasets into one JSONL with {text, label} and dedup."""
import csv
import glob
import hashlib
import json
import os
import re
import sys
from pathlib import Path

import pyarrow.parquet as pq

DATA_DIR = Path(__file__).parent / "dataset"
OUT = Path(__file__).parent / "data.jsonl"
CACHE_DIR = Path(__file__).parent / "cache"
REFRESH = "--refresh" in sys.argv


def _find_csv(directory) -> list[Path]:
    """Find all CSV files in a directory, sorted by name."""
    return sorted(Path(directory).glob("*.csv"))


def extract_claude_fable():
    """Yield {text, label: 'ai'} from claude-fable-5 traces (assistant text blocks only)."""
    for path in sorted(glob.glob(str(DATA_DIR / "claude_fable" / "*.jsonl"))):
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


def extract_linkedin_posts():
    """Yield {text, label: 'ai'} from prompt_to_linkedin_post parquet."""
    path = DATA_DIR / "linkedin_posts" / "data" / "train-00000-of-00001.parquet"
    if not path.exists():
        return
    table = pq.read_table(path)
    cols = table.column_names
    # Find the output/post column (not the prompt column)
    text_col = None
    for col in ("output", "post", "response", "text", "completion"):
        if col in cols:
            text_col = col
            break
    if text_col is None:
        # Use the last column as fallback
        text_col = cols[-1]
    for text in table.column(text_col).to_pylist():
        text = str(text).strip() if text else ""
        if text:
            yield {"text": text, "label": "ai"}


def extract_sentiment140():
    """Yield {text, label: 'human'} from sentiment140 (Kaggle).

    CSV with no header: polarity, id, date, query, user, text
    All tweets are human (pre-2017, pre-ChatGPT).
    """
    for path in _find_csv(DATA_DIR / "sentiment140"):
        with open(path, encoding="latin-1") as f:
            reader = csv.reader(f)
            for row in reader:
                if len(row) >= 6:
                    text = row[5].strip()
                    if text:
                        yield {"text": text, "label": "human"}


def extract_reddit_ds_posts():
    """Yield {text, label: 'human'} from reddit data science posts (Kaggle).

    Reddit posts from 2022 (pre-ChatGPT). Use title + post column.
    """
    for path in _find_csv(DATA_DIR / "reddit_ds_posts"):
        with open(path, encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            for row in reader:
                title = (row.get("title") or "").strip()
                body = (row.get("post") or row.get("selftext") or "").strip()
                text = f"{title}\n{body}".strip() if body else title
                if text and text != "[deleted]" and text != "[removed]":
                    yield {"text": text, "label": "human"}


def extract_reddit_1m_comments():
    """Yield {text, label: 'human'} from 1M reddit comments (Kaggle).

    Comments from 2019 (pre-ChatGPT).
    """
    for path in _find_csv(DATA_DIR / "reddit_1m_comments"):
        with open(path, encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            for row in reader:
                text = (row.get("body") or row.get("text") or row.get("comment") or "").strip()
                if text and text != "[deleted]" and text != "[removed]":
                    yield {"text": text, "label": "human"}


def extract_linkedin_influencers():
    """Yield {text, label: 'human'} from LinkedIn influencer data (Kaggle).

    LinkedIn posts from influencers (2021, pre-ChatGPT).
    """
    for path in _find_csv(DATA_DIR / "linkedin_influencers"):
        with open(path, encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            for row in reader:
                text = (row.get("content") or row.get("text") or row.get("post") or "").strip()
                if text:
                    yield {"text": text, "label": "human"}


def extract_synthetic():
    """Yield {text, label: 'ai'} from generated synthetic slop."""
    path = DATA_DIR / "synthetic" / "synthetic.jsonl"
    if not path.exists():
        return
    with open(path) as f:
        for line in f:
            row = json.loads(line)
            text = row.get("text", "").strip()
            if text:
                yield {"text": text, "label": "ai"}


def extract_aigtbench():
    """Yield {text, label} from AIGTBench parquet shards.

    label: 0=human, 1=ai. Columns: text, label, model, social_media_platform.
    Train + test splits, 4 parquet shards total.
    """
    for path in sorted((DATA_DIR / "aigtbench" / "data").glob("*.parquet")):
        table = pq.read_table(path, columns=["text", "label"])
        texts = table.column("text").to_pylist()
        labels = table.column("label").to_pylist()
        for text, label in zip(texts, labels):
            text = text.strip() if text else ""
            if not text:
                continue
            yield {"text": text, "label": "ai" if str(label) == "1" else "human"}


def extract_unmasking():
    """Yield {text, label} from Unmasking-the-Imposters JSONL files.

    9 subsets, each with train/val/test.json. label: 0=human, 1=ai.
    Human tweets are identical across subsets, so dedup handles that.
    """
    base = DATA_DIR / "unmasking"
    if not base.exists():
        return
    for subset_dir in sorted(base.iterdir()):
        if not subset_dir.is_dir() or subset_dir.name.startswith("."):
            continue
        for split in ("train", "val", "test"):
            path = subset_dir / f"{split}.json"
            if not path.exists():
                continue
            with open(path) as f:
                for line in f:
                    row = json.loads(line)
                    text = (row.get("text") or "").strip()
                    label = row.get("label")
                    if text and label == 1:
                        yield {"text": text, "label": "ai"}
                    elif text and label == 0:
                        yield {"text": text, "label": "human"}


def extract_raid():
    """Yield {text, label} from RAID train_none.csv (reddit domain only).

    CSV columns: id, adv_source_id, source_id, model, decoding, repetition_penalty,
    attack, domain, title, prompt, generation.
    model='human' for human text, otherwise AI. Text is in 'generation' column.
    Only reddit domain rows are included per dataset selection criteria.
    """
    path = DATA_DIR / "raid" / "train_none.csv"
    if not path.exists():
        return
    with open(path, encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            if row.get("domain") != "reddit":
                continue
            text = (row.get("generation") or "").strip()
            if not text:
                continue
            model = row.get("model", "")
            if model == "human":
                yield {"text": text, "label": "human"}
            else:
                yield {"text": text, "label": "ai"}


def extract_lmsys():
    """Yield {text, label: 'ai'} from LMSYS-Chat-GPT-5-Chat-Response parquet files.

    Columns: id, content (list of {content, role}), teacher_response, category, ...
    teacher_response is the GPT-5 response — that's the AI text we want.
    """
    base = DATA_DIR / "lmsys" / "data"
    if not base.exists():
        return
    for path in sorted(base.glob("train-*.parquet")):
        table = pq.read_table(path, columns=["teacher_response"])
        for text in table.column("teacher_response").to_pylist():
            text = str(text).strip() if text else ""
            if text:
                yield {"text": text, "label": "ai"}


def extract_moltbook():
    """Yield {text, label: 'ai'} from Moltbook Observatory Archive.

    Moltbook is a social network for AI agents only — all content is AI-generated.
    Date-partitioned parquet files under data/posts/ and data/comments/.
    Posts: use title + content. Comments: use content.
    """
    base = DATA_DIR / "moltbook" / "data"
    for table in ("posts", "comments"):
        directory = base / table
        if not directory.exists():
            continue
        for path in sorted(directory.glob("*.parquet")):
            table_obj = pq.read_table(path, columns=["content"])
            for text in table_obj.column("content").to_pylist():
                text = str(text).strip() if text else ""
                if text and text != "Deleted comment":
                    yield {"text": text, "label": "ai"}


def normalize_readme(text):
    """Normalize readme markdown to roughly match the extension's toMarkdown output.

    The extension renders markdown-body HTML, so images/badges (no text) and
    HTML comments disappear. Code fences, headings and links are kept as-is.
    """
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    text = re.sub(r"<img[^>]*>", "", text, flags=re.I | re.S)
    text = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def extract_github_readmes():
    """Yield {text, label} from downloaded github readmes (human + ai)."""
    base = DATA_DIR / "github_readmes"
    if not base.exists():
        return
    for filename, label in (("human.jsonl", "human"), ("ai.jsonl", "ai")):
        path = base / filename
        if not path.exists():
            continue
        with open(path) as f:
            for line in f:
                row = json.loads(line)
                text = normalize_readme(row.get("text") or "")
                if text:
                    yield {"text": text, "label": label}


def dedup(records):
    """Yield records with unique text (by hash)."""
    seen = set()
    for r in records:
        h = hashlib.md5(r["text"].encode()).hexdigest()
        if h in seen:
            continue
        seen.add(h)
        yield r


SOURCES = [
    ("claude_fable", extract_claude_fable),
    ("linkedin_posts", extract_linkedin_posts),
    ("sentiment140", extract_sentiment140),
    ("reddit_ds_posts", extract_reddit_ds_posts),
    ("reddit_1m_comments", extract_reddit_1m_comments),
    ("linkedin_influencers", extract_linkedin_influencers),
    ("synthetic", extract_synthetic),
    ("aigtbench", extract_aigtbench),
    ("unmasking", extract_unmasking),
    ("raid", extract_raid),
    ("lmsys", extract_lmsys),
    ("moltbook", extract_moltbook),
    ("github_readmes", extract_github_readmes),
]


def iter_cached(name, fn):
    """Yield records for a source, caching extraction to data/cache/{name}.jsonl.

    The cache is reused when it's newer than everything under dataset/{name},
    so adding a new source doesn't re-parse all raw datasets. `--refresh`
    forces re-extraction of every source. Only successful extractions are
    cached (a partial tmp is left behind on error).
    """
    src_dir = DATA_DIR / name
    newest_input = 0.0
    if src_dir.exists():
        newest_input = max((p.stat().st_mtime for p in src_dir.rglob("*") if p.is_file()), default=0.0)

    cache = CACHE_DIR / f"{name}.jsonl"
    if not REFRESH and cache.exists() and (newest_input == 0.0 or cache.stat().st_mtime > newest_input):
        with open(cache) as f:
            for line in f:
                yield json.loads(line)
        return

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    tmp = cache.with_suffix(".tmp")
    with open(tmp, "w") as f:
        for r in fn():
            f.write(json.dumps(r) + "\n")
            yield r
    os.replace(tmp, cache)


def balance(path=None):
    """Downsample majority class to match minority class count in-place."""
    import os
    import random

    path = path or OUT
    random.seed(42)
    counts = {"ai": 0, "human": 0}
    with open(path) as f:
        for line in f:
            counts[json.loads(line)["label"]] += 1

    minority = min(counts.values())
    majority = "ai" if counts["ai"] > counts["human"] else "human"
    keep_prob = minority / counts[majority]

    kept = {"ai": 0, "human": 0}
    with open(path) as fin, open(f"{path}.tmp", "w") as fout:
        for line in fin:
            label = json.loads(line)["label"]
            if label == majority and random.random() > keep_prob:
                continue
            fout.write(line)
            kept[label] += 1

    os.replace(f"{path}.tmp", path)
    print(f"Balanced: {kept['ai']} ai, {kept['human']} human (dropped {counts[majority] - kept[majority]} {majority})")
    print(f"Wrote {kept['ai'] + kept['human']} records ({kept['ai']} ai, {kept['human']} human) to {path}")


if __name__ == "__main__":
    seen = set()
    total = 0
    ai = 0
    human = 0
    with open(OUT, "w") as f:
        for name, fn in SOURCES:
            n = 0
            try:
                for r in iter_cached(name, fn):
                    h = hashlib.md5(r["text"].encode()).hexdigest()
                    if h in seen:
                        continue
                    seen.add(h)
                    r["source"] = name
                    f.write(json.dumps(r) + "\n")
                    total += 1
                    if r["label"] == "ai":
                        ai += 1
                    else:
                        human += 1
                    n += 1
            except Exception as e:
                print(f"  {name}: ERROR - {e}")
                continue
            print(f"  +{n} from {name}")
    print(f"Wrote {total} records ({ai} ai, {human} human) to {OUT}")
    balance()
