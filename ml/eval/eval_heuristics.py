"""Evaluate heuristics on N samples from each dataset source."""
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent / "data"))
sys.path.insert(0, str(Path(__file__).parent.parent / "model"))

import preprocess as pp
from heuristics import score

random.seed(42)

N = int(sys.argv[1]) if len(sys.argv) > 1 else 5

for name, fn in pp.SOURCES:
    # Stream records, collect up to N samples via reservoir sampling
    pool = []
    count = 0
    try:
        for r in fn():
            count += 1
            if len(pool) < N:
                pool.append(r)
            else:
                idx = random.randint(0, count - 1)
                if idx < N:
                    pool[idx] = r
    except Exception as e:
        print(f"[{name}] ERROR: {e}\n")
        continue

    if count == 0:
        print(f"[{name}] (empty)\n")
        continue

    print(f"[{name}] {count} records, showing {len(pool)}")
    for r in pool:
        text = r["text"]
        total, breakdown = score(text)
        verdict = "SLOP" if total >= 10 else "human"
        preview = text[:120].replace("\n", " ")
        if len(text) > 120:
            preview += "..."
        print(f"  [{r['label']:5s}] score={total:>3d} ({verdict})  {preview}")
        if breakdown:
            rules_str = ", ".join(f"{n}({c})" for n, w, c, s in breakdown)
            print(f"         rules: {rules_str}")
    print()
