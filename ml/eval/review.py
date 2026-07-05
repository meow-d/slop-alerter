"""Review random snippets from each dataset source."""
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent / "data"))

import preprocess as pp

def main():
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 5
    label_filter = sys.argv[2] if len(sys.argv) > 2 else None

    random.seed(42)

    for name, fn in pp.SOURCES:
        records = []
        try:
            for r in fn():
                if label_filter and r["label"] != label_filter:
                    continue
                records.append(r)
        except Exception as e:
            print(f"[{name}] ERROR: {e}\n")
            continue

        if not records:
            print(f"[{name}] (empty or no matching labels)\n")
            continue

        samples = random.sample(records, min(n, len(records)))
        print(f"[{name}] {len(records)} records" +
              (f" (label={label_filter})" if label_filter else ""))
        for r in samples:
            text = r["text"][:200]
            if len(r["text"]) > 200:
                text += "..."
            print(f"  [{r['label']}] {text}")
        print()

if __name__ == "__main__":
    main()
