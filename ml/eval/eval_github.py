"""Evaluate the model on held-out github readmes (human + ai).

Usage: uv run python eval_github.py [threshold] [n_per_class]
Reads ml/data/dataset/github_readmes/{human,ai}_eval.jsonl ({repo, text}).
"""
import json
import random
import sys
from pathlib import Path

import fasttext
import numpy as np

# fasttext 0.9.3 calls np.array(probs, copy=False), which numpy>=2 rejects when
# a copy is needed. Drop the copy flag so predict works.
_orig_array = np.array
def _array_allow_copy(*args, **kwargs):
    kwargs.pop("copy", None)
    return _orig_array(*args, **kwargs)
np.array = _array_allow_copy

MODEL = Path(__file__).parent.parent / "model" / "model.bin"
EVAL_DIR = Path(__file__).parent.parent / "data" / "dataset" / "github_readmes"


def predict(model, text: str, threshold: float) -> tuple[str, float]:
    text = text.replace("\n", " ")
    labels, probs = model.predict(text, 2)
    probs_map = dict(zip(labels, probs))
    ai_prob = float(probs_map.get("__label__ai", 0))
    human_prob = float(probs_map.get("__label__human", 0))
    label = "ai" if ai_prob >= threshold and ai_prob > human_prob else "human"
    return label, max(ai_prob, human_prob)


def load_records(path: Path) -> list[dict]:
    if not path.exists():
        return []
    with open(path) as f:
        return [json.loads(line) for line in f]


def main():
    threshold = float(sys.argv[1]) if len(sys.argv) > 1 else 0.75
    n = int(sys.argv[2]) if len(sys.argv) > 2 else 0

    human = load_records(EVAL_DIR / "human_eval.jsonl")
    ai = load_records(EVAL_DIR / "ai_eval.jsonl")
    if not human and not ai:
        print(f"No eval data in {EVAL_DIR} (expected human_eval.jsonl / ai_eval.jsonl)")
        sys.exit(1)

    random.seed(42)
    if n:
        human = random.sample(human, min(n, len(human)))
        ai = random.sample(ai, min(n, len(ai)))

    model = fasttext.load_model(str(MODEL))

    correct = total = fp = fn = 0
    examples = []

    def run(records, true_label):
        nonlocal correct, total, fp, fn
        for r in records:
            pred, conf = predict(model, r["text"], threshold)
            total += 1
            if pred == true_label:
                correct += 1
            elif true_label == "human":
                fp += 1
                examples.append(("FP", r.get("repo", ""), r["text"][:120], conf))
            else:
                fn += 1
                examples.append(("FN", r.get("repo", ""), r["text"][:120], conf))

    run(human, "human")
    run(ai, "ai")

    print(f"model: {MODEL.name}  threshold={threshold}")
    print(f"human: {len(human)}  ai: {len(ai)}")
    print(f"accuracy: {correct / total:.3f} ({correct}/{total})")
    print(f"false positives (human->ai): {fp}/{len(human)} = {fp / max(len(human), 1):.3f}")
    print(f"false negatives (ai->human): {fn}/{len(ai)} = {fn / max(len(ai), 1):.3f}")
    print("\nmisclassified examples:")
    for kind, repo, text, conf in examples[:10]:
        print(f"  [{kind}] {conf:.2f} {repo}: {text}")


if __name__ == "__main__":
    main()
