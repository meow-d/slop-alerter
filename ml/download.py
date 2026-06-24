"""Download selected datasets from HuggingFace."""
from huggingface_hub import snapshot_download

DATASETS = {
    "llmtrace": "lrrrrrrrrrr/LLMTrace_detection",
    "claude": "armand0e/claude-fable-5-claude-code",
}

if __name__ == "__main__":
    for name, repo_id in DATASETS.items():
        print(f"Downloading {name} ({repo_id})...")
        snapshot_download(
            repo_id,
            repo_type="dataset",
            local_dir=f"dataset/{name}",
        )
        print(f"  done: dataset/{name}")
