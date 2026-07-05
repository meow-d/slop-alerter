"""Download datasets from HuggingFace and Kaggle.

HuggingFace datasets are downloaded via huggingface_hub.
Kaggle datasets require kaggle credentials at ~/.kaggle/kaggle.json
and the kaggle package installed.
"""
import subprocess
from pathlib import Path

from huggingface_hub import hf_hub_download, snapshot_download

DATA_DIR = Path(__file__).parent / "dataset"

# HuggingFace (full repo)
HF_SNAPSHOTS = {
    "claude_fable": "armand0e/claude-fable-5-claude-code",
    "aigtbench": "tarryzhang/AIGTBench",
    "unmasking": "redasers/Unmasking-the-Imposters",
    "lmsys": "ytz20/LMSYS-Chat-GPT-5-Chat-Response",
}

# HuggingFace snapshots with allow_patterns (download only specific files)
HF_SNAPSHOTS_FILTERED = [
    ("moltbook", "SimulaMet/moltbook-observatory-archive", "data/posts/*.parquet"),
    ("moltbook", "SimulaMet/moltbook-observatory-archive", "data/comments/*.parquet"),
]

# HuggingFace single-file downloads (parquet shards)
HF_FILES = [
    ("linkedin_posts", "ShayanShamsi/prompt_to_linkedin_post", "data/train-00000-of-00001.parquet"),
]

# wget downloads
WGET_DOWNLOADS = [
    ("raid", "https://dataset.raid-bench.xyz/train_none.csv"),
]

# Kaggle datasets
# format: (local_name, kaggle_slug)
KAGGLE_DATASETS = [
    ("sentiment140", "kazanova/sentiment140"),
    ("reddit_ds_posts", "maksymshkliarevskyi/reddit-data-science-posts"),
    ("reddit_1m_comments", "smagnan/1-million-reddit-comments-from-40-subreddits"),
    ("linkedin_influencers", "shreyasajal/linkedin-influencers-data"),
]


def download_hf():
    for name, repo_id in HF_SNAPSHOTS.items():
        dest = DATA_DIR / name
        if dest.exists() and any(dest.iterdir()):
            print(f"  skip {name} (already downloaded)")
            continue
        print(f"Downloading {name} ({repo_id})...")
        snapshot_download(repo_id, repo_type="dataset", local_dir=str(dest))
        print(f"  done: dataset/{name}")

    for name, repo_id, pattern in HF_SNAPSHOTS_FILTERED:
        dest = DATA_DIR / name
        print(f"Downloading {name} ({repo_id}, pattern={pattern})...")
        snapshot_download(repo_id, repo_type="dataset", local_dir=str(dest), allow_patterns=[pattern])
        print(f"  done: dataset/{name}")

    for name, repo_id, filepath in HF_FILES:
        dest = DATA_DIR / name
        if dest.exists() and any(dest.iterdir()):
            print(f"  skip {name} (already downloaded)")
            continue
        print(f"Downloading {name} shard ({repo_id})...")
        hf_hub_download(repo_id, filepath, repo_type="dataset", local_dir=str(dest))
        print(f"  done: dataset/{name}")


def download_kaggle():
    for name, slug in KAGGLE_DATASETS:
        dest = DATA_DIR / name
        if dest.exists() and any(dest.iterdir()):
            print(f"  skip {name} (already downloaded)")
            continue
        print(f"Downloading {name} ({slug})...")
        dest.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            ["kaggle", "datasets", "download", "-p", str(dest), "--unzip", slug],
            check=True,
        )
        print(f"  done: dataset/{name}")


def download_wget():
    for name, url in WGET_DOWNLOADS:
        dest = DATA_DIR / name
        dest.mkdir(parents=True, exist_ok=True)
        filename = url.split("/")[-1]
        filepath = dest / filename
        if filepath.exists():
            print(f"  skip {name} (already downloaded)")
            continue
        print(f"Downloading {name} ({url})...")
        subprocess.run(["wget", "-q", "--show-progress", "-O", str(filepath), url], check=True)
        print(f"  done: dataset/{name}/{filename}")


if __name__ == "__main__":
    import sys
    if "--kaggle" in sys.argv:
        download_kaggle()
    elif "--hf" in sys.argv:
        download_hf()
    elif "--wget" in sys.argv:
        download_wget()
    else:
        download_hf()
        download_wget()
        download_kaggle()
