"""Standardize datasets into one JSONL with {text, label} and dedup."""
import csv
import glob
import hashlib
import json
from pathlib import Path

import pyarrow.parquet as pq

TWITTER_LIMIT = 50000


def _find_csv(directory: str) -> list[Path]:
    """Find all CSV files in a directory, sorted by name."""
    return sorted(Path(directory).glob("*.csv"))


def _find_jsonl(directory: str) -> list[Path]:
    """Find all JSONL files in a directory, sorted by name."""
    return sorted(Path(directory).glob("*.jsonl"))


def extract_llmtrace():
    """Yield {text, label} from LLMTrace (English, human/ai only)."""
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


def extract_claude_fable():
    """Yield {text, label: 'ai'} from claude-fable-5 traces (assistant text blocks only)."""
    for path in sorted(glob.glob("dataset/claude_fable/*.jsonl")):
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


def extract_claude_opus():
    """Yield {text, label: 'ai'} from claude-opus reasoning dataset.

    OpenAI chat format JSONL: {category, messages, model}
    Use *_no_reasoning.jsonl files (reasoning already stripped).
    Extract assistant messages only.
    """
    for path in sorted(Path("dataset/claude_opus").glob("*_no_reasoning.jsonl")):
        with open(path) as f:
            for line in f:
                row = json.loads(line)
                messages = row.get("messages", [])
                for msg in messages:
                    if msg.get("role") != "assistant":
                        continue
                    text = msg.get("content", "").strip()
                    if text:
                        yield {"text": text, "label": "ai"}


def extract_chatgpt_scraped():
    """Yield {text, label: 'ai'} from scraped ChatGPT conversations.

    JSON files with conversation: list. Even-indexed = user, odd = assistant.
    Some messages are lists (ShareGPT format), some are strings.
    We only want assistant responses (odd indices).
    """
    for path in sorted(Path("dataset/chatgpt_scraped").glob("*.json")):
        with open(path) as f:
            try:
                data = json.load(f)
            except json.JSONDecodeError:
                continue
        if not isinstance(data, list):
            data = [data]
        for conv in data:
            messages = conv.get("conversation", [])
            for i, msg in enumerate(messages):
                if i % 2 == 0:
                    continue  # user messages
                # Handle both string and list message formats
                if isinstance(msg, str):
                    text = msg.strip()
                elif isinstance(msg, list):
                    text = " ".join(str(m).strip() for m in msg if m).strip()
                else:
                    continue
                if text:
                    yield {"text": text, "label": "ai"}


def extract_linkedin_posts():
    """Yield {text, label: 'ai'} from prompt_to_linkedin_post parquet."""
    path = Path("dataset/linkedin_posts/data/train-00000-of-00001.parquet")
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


def extract_synthetic_subreddit():
    """Yield {text, label: 'ai'} from synthetic subreddit comments (Kaggle)."""
    for path in _find_csv("dataset/synthetic_subreddit"):
        with open(path, encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            for row in reader:
                text = (row.get("body") or row.get("text") or row.get("comment") or "").strip()
                if text:
                    yield {"text": text, "label": "ai"}


def extract_hate_speech():
    """Yield {text, label: 'ai'} from hate speech detection dataset (Kaggle).

    All 1,829 rows are synthetic AI-generated social media posts (Twitter/Reddit)
    with hate speech labels (hateful/offensive/neutral). The text is clearly
    machine-generated (nonsensical sentences with template phrases).
    All rows are labeled 'ai' for our purposes.
    """
    for path in _find_csv("dataset/hate_speech"):
        with open(path, encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            for row in reader:
                text = (row.get("text") or "").strip()
                if text:
                    yield {"text": text, "label": "ai"}


def extract_synthetic_tweets():
    """Yield {text, label: 'ai'} from synthetic tweets dataset (Kaggle).

    Nested dirs: synthetic_tweet_datasets/{topic}/{GPT2,GPT3,GPTJ}/*.csv
    CSV columns: ['', 'Text', 'Synthetic'] where Synthetic=1 means AI.
    Skip scrapped_tweets (only tweet IDs).
    """
    base = Path("dataset/synthetic_tweets/synthetic_tweet_datasets")
    if not base.exists():
        return
    for path in sorted(base.glob("*/GPT*/*.csv")):
        with open(path, encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            for row in reader:
                text = (row.get("Text") or "").strip()
                if text:
                    yield {"text": text, "label": "ai"}


def extract_gen_ai_misinfo():
    """Yield {text, label} from gen AI misinformation detection dataset (Kaggle).

    Has platform labels. Need to inspect format after download.
    """
    for path in _find_csv("dataset/gen_ai_misinfo"):
        with open(path, encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            for row in reader:
                text = (row.get("text") or row.get("content") or row.get("article") or "").strip()
                if not text:
                    continue
                # Check for label column
                label_raw = row.get("label") or row.get("is_ai") or row.get("generated") or ""
                if label_raw.lower() in ("1", "ai", "true", "generated", "machine"):
                    yield {"text": text, "label": "ai"}
                elif label_raw.lower() in ("0", "human", "false", "real", "authentic"):
                    yield {"text": text, "label": "human"}
                # If no recognizable label, skip


def extract_sentiment140():
    """Yield {text, label: 'human'} from sentiment140 (Kaggle).

    CSV with no header: polarity, id, date, query, user, text
    All tweets are human (pre-2017, pre-ChatGPT).
    """
    for path in _find_csv("dataset/sentiment140"):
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
    for path in _find_csv("dataset/reddit_ds_posts"):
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
    for path in _find_csv("dataset/reddit_1m_comments"):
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
    for path in _find_csv("dataset/linkedin_influencers"):
        with open(path, encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            for row in reader:
                text = (row.get("content") or row.get("text") or row.get("post") or "").strip()
                if text:
                    yield {"text": text, "label": "human"}


def extract_synthetic():
    """Yield {text, label: 'ai'} from generated synthetic slop."""
    path = Path("dataset/synthetic/synthetic.jsonl")
    if not path.exists():
        return
    with open(path) as f:
        for line in f:
            row = json.loads(line)
            text = row.get("text", "").strip()
            if text:
                yield {"text": text, "label": "ai"}


def extract_twitter():
    """Yield {text, label: 'human'} from a Twitter parquet shard."""
    path = Path("dataset/twitter/data/train-00000-of-00041-3f49db2da17edd5a.parquet")
    if not path.exists():
        return
    table = pq.read_table(path, columns=["tweet"])
    for i, text in enumerate(table.column("tweet").to_pylist()):
        if i >= TWITTER_LIMIT:
            break
        text = text.strip() if text else ""
        if text:
            yield {"text": text, "label": "human"}


def extract_aigtbench():
    """Yield {text, label} from AIGTBench parquet shards.

    label: 0=human, 1=ai. Columns: text, label, model, social_media_platform.
    Train + test splits, 4 parquet shards total.
    """
    for path in sorted(Path("dataset/aigtbench/data").glob("*.parquet")):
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
    base = Path("dataset/unmasking")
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
    """Yield {text, label} from RAID train_none.csv.

    CSV columns: id, adv_source_id, source_id, model, decoding, repetition_penalty,
    attack, domain, title, prompt, generation.
    model='human' for human text, otherwise AI. Text is in 'generation' column.
    """
    path = Path("dataset/raid/train_none.csv")
    if not path.exists():
        return
    with open(path, encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            text = (row.get("generation") or "").strip()
            if not text:
                continue
            model = row.get("model", "")
            if model == "human":
                yield {"text": text, "label": "human"}
            else:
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


SOURCES = [
    ("llmtrace", extract_llmtrace),
    ("mage", extract_mage),
    ("claude_fable", extract_claude_fable),
    ("claude_opus", extract_claude_opus),
    ("chatgpt_scraped", extract_chatgpt_scraped),
    ("linkedin_posts", extract_linkedin_posts),
    ("synthetic_subreddit", extract_synthetic_subreddit),
    ("hate_speech", extract_hate_speech),
    ("sentiment140", extract_sentiment140),
    ("reddit_ds_posts", extract_reddit_ds_posts),
    ("reddit_1m_comments", extract_reddit_1m_comments),
    ("linkedin_influencers", extract_linkedin_influencers),
    ("synthetic", extract_synthetic),
    ("twitter", extract_twitter),
    ("aigtbench", extract_aigtbench),
    ("unmasking", extract_unmasking),
    ("raid", extract_raid),
]


if __name__ == "__main__":
    seen = set()
    total = 0
    ai = 0
    human = 0
    with open("data.jsonl", "w") as f:
        for name, fn in SOURCES:
            n = 0
            try:
                for r in fn():
                    h = hashlib.md5(r["text"].encode()).hexdigest()
                    if h in seen:
                        continue
                    seen.add(h)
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
    print(f"Wrote {total} records ({ai} ai, {human} human) to data.jsonl")
