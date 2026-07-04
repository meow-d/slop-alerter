"""Download datasets from HuggingFace and Kaggle.

HuggingFace datasets are downloaded via huggingface_hub.
Kaggle datasets require kaggle credentials at ~/.kaggle/kaggle.json
and the kaggle package installed.
"""
import subprocess
from pathlib import Path

from huggingface_hub import hf_hub_download, snapshot_download

# HuggingFace (full repo)
HF_SNAPSHOTS = {
    "llmtrace": "iitolstykh/LLMTrace_classification",
    "claude_fable": "armand0e/claude-fable-5-claude-code",
    "claude_opus": "angrygiraffe/claude-opus-4.6-4.7-reasoning-8.7k",
    "chatgpt_scraped": "ar852/scraped-chatgpt-conversations",
    "aigtbench": "tarryzhang/AIGTBench",
    "unmasking": "redasers/Unmasking-the-Imposters",
}

# HuggingFace single-file downloads (parquet shards)
HF_FILES = [
    ("linkedin_posts", "ShayanShamsi/prompt_to_linkedin_post", "data/train-00000-of-00001.parquet"),
]

# download as snapshot
HF_SNAPSHOTS["mage"] = "yaful/MAGE"

# wget downloads
WGET_DOWNLOADS = [
    ("raid", "https://dataset.raid-bench.xyz/train_none.csv"),
]

# Kaggle datasets
# format: (local_name, kaggle_slug)
KAGGLE_DATASETS = [
    ("synthetic_subreddit", "kishanvavdara/synthetic-subreddit-comments"),
    ("hate_speech", "ziya07/hate-speech-detection-dataset-for-social-media"),
    ("synthetic_tweets", "rjschwarz/synthetic-tweets-dataset"),
    ("gen_ai_misinfo", "atharvasoundankar/gen-ai-misinformation-detection-datase-20242025"),
    ("sentiment140", "kazanova/sentiment140"),
    ("reddit_ds_posts", "maksymshkliarevskyi/reddit-data-science-posts"),
    ("reddit_1m_comments", "smagnan/1-million-reddit-comments-from-40-subreddits"),
    ("linkedin_influencers", "shreyasajal/linkedin-influencers-data"),
]


def download_hf():
    for name, repo_id in HF_SNAPSHOTS.items():
        dest = Path(f"dataset/{name}")
        if dest.exists() and any(dest.iterdir()):
            print(f"  skip {name} (already downloaded)")
            continue
        print(f"Downloading {name} ({repo_id})...")
        snapshot_download(repo_id, repo_type="dataset", local_dir=str(dest))
        print(f"  done: dataset/{name}")

    for name, repo_id, filepath in HF_FILES:
        dest = Path(f"dataset/{name}")
        if dest.exists() and any(dest.iterdir()):
            print(f"  skip {name} (already downloaded)")
            continue
        print(f"Downloading {name} shard ({repo_id})...")
        hf_hub_download(repo_id, filepath, repo_type="dataset", local_dir=str(dest))
        print(f"  done: dataset/{name}")


def download_kaggle():
    for name, slug in KAGGLE_DATASETS:
        dest = Path(f"dataset/{name}")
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
        dest = Path(f"dataset/{name}")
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
