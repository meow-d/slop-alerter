"""Download datasets from HuggingFace.

Reddit (smagnan/1-million-reddit-comments) requires Kaggle credentials
and is not downloaded here. Install kaggle CLI and configure ~/.kaggle/kaggle.json
to enable it.
"""
from huggingface_hub import hf_hub_download, snapshot_download

SNAPSHOTS = {
    "llmtrace": "lrrrrrrrrrr/LLMTrace_detection",
    "claude": "armand0e/claude-fable-5-claude-code",
    "mage": "yaful/MAGE",
}

# Large datasets: download only one parquet shard to keep it manageable
SHARDS = [
    ("wikipedia", "wikimedia/wikipedia", "20231101.en/train-00000-of-00041.parquet"),
    ("twitter", "enryu43/twitter100m_tweets", "data/train-00000-of-00041-3f49db2da17edd5a.parquet"),
]

if __name__ == "__main__":
    for name, repo_id in SNAPSHOTS.items():
        print(f"Downloading {name} ({repo_id})...")
        snapshot_download(repo_id, repo_type="dataset", local_dir=f"dataset/{name}")
        print(f"  done: dataset/{name}")

    for name, repo_id, filepath in SHARDS:
        print(f"Downloading {name} shard ({repo_id})...")
        hf_hub_download(repo_id, filepath, repo_type="dataset", local_dir=f"dataset/{name}")
        print(f"  done: dataset/{name}/{filepath}")
