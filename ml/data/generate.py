"""Generate synthetic AI text for social media platforms.

Uses an OpenAI-compatible API to rewrite or reply to existing tweets and
reddit posts from the dataset. Each sample picks a random instruction
(rewrite, paraphrase, improve, reply to, make a joke, etc.).

Output: dataset/synthetic/synthetic.jsonl with {text, label: "ai"}
"""
import json
import os
import random
from pathlib import Path

from openai import OpenAI

DATA_DIR = Path(__file__).parent / "dataset"
OUT = Path(__file__).parent / "data.jsonl"

client = OpenAI()
MODEL = "free"

CONSTRAINTS = "Output only the post text, no preamble."

INSTRUCTIONS = [
    "Rewrite this {platform} post.",
    "Paraphrase this {platform} post.",
    "Improve this {platform} post to sound more professional and polished.",
    "Rewrite this {platform} post adding bullet points and structure.",
    "Rewrite this {platform} post with more enthusiasm.",
    "Turn this {platform} post into a LinkedIn-style thought leadership post.",
    "Rewrite this {platform} post but add an inspirational conclusion.",
    "Reply to this {platform} post.",
    "Reply to this {platform} post disagreeing with it.",
    "Reply to this {platform} post with a joke.",
    "Reply to this {platform} post with unsolicited advice.",
    "Reply to this {platform} post with a personal anecdote.",
]

PLATFORMS = ["reddit", "twitter"]


def generate(prompt: str) -> str:
    resp = client.chat.completions.create(
        model=MODEL,
        messages=[{"role": "user", "content": prompt}],
    )
    return resp.choices[0].message.content.strip()


def make_prompt(original: str) -> str:
    platform = random.choice(PLATFORMS)
    instruction = random.choice(INSTRUCTIONS).format(platform=platform)
    return f"{instruction} {CONSTRAINTS}\n\nOriginal post:\n{original[:500]}"


def load_human_samples(path: str, n: int) -> list[str]:
    records = []
    with open(path) as f:
        for line in f:
            r = json.loads(line)
            if r["label"] == "human" and len(r["text"]) > 50:
                records.append(r["text"])
    return random.sample(records, min(n, len(records)))


if __name__ == "__main__":
    out_dir = DATA_DIR / "synthetic"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "synthetic.jsonl"

    N = 3000

    print(f"Generating {N} synthetic samples from existing posts...")

    samples = load_human_samples(str(OUT), N)

    with open(out_path, "w") as f:
        for i, original in enumerate(samples):
            try:
                text = generate(make_prompt(original))
                if text:
                    f.write(json.dumps({"text": text, "label": "ai"}) + "\n")
                    if (i + 1) % 50 == 0:
                        print(f"  {i+1}/{N} ({len(text)} chars)")
            except Exception as e:
                print(f"  #{i+1} FAILED: {e}")

    print(f"Done. {len(samples)} samples written to {out_path}")
