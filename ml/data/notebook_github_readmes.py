"""Kaggle notebook: pull ~29k human github readmes from BigQuery into JSONL.

This file is meant to be pasted into a Kaggle notebook and run there -- the
github/github-repos Kaggle dataset has no downloadable files; its data lives
in `bigquery-public-data.github_repos.*`, which Kaggle notebooks can query for
free via the BigQuery client.

How to use:
1. Go to https://www.kaggle.com/datasets/github/github-repos and click "New Notebook".
2. Paste this whole file into a cell and run it.
3. Download `github_readmes/human.jsonl` and `github_readmes/human_eval.jsonl`
   from the notebook's output files panel.
4. Drop both into ml/data/dataset/github_readmes/ (create the dir).

The snapshot is from 2019 (pre-ChatGPT), so all readmes are guaranteed
human-written.
"""
import json
import os
from collections import Counter

from google.cloud import bigquery

TRAIN_N = 25000
EVAL_N = 4000

client = bigquery.Client()


def list_tables():
    query = """
        SELECT table_name
        FROM `bigquery-public-data.github_repos.INFORMATION_SCHEMA.TABLES`
        ORDER BY table_name
    """
    names = [r.table_name for r in client.query(query).result()]
    print("github_repos tables:", ", ".join(names))
    return names


def fetch_readmes(tables):
    if "readme_contents" in tables:
        query = f"""
            SELECT repo_name, content
            FROM `bigquery-public-data.github_repos.readme_contents`
            WHERE content IS NOT NULL
              AND LENGTH(content) > 200
            ORDER BY RAND()
            LIMIT {TRAIN_N + EVAL_N}
        """
        return client.query(query).result()

    # fallback: join files+contents for README.md (slower, scans more bytes)
    query = f"""
        SELECT f.repo_name, c.content
        FROM `bigquery-public-data.github_repos.files` AS f
        JOIN `bigquery-public-data.github_repos.contents` AS c
          ON f.id = c.id
        WHERE LOWER(f.path) = 'readme.md'
          AND c.content IS NOT NULL
          AND LENGTH(c.content) > 200
        ORDER BY RAND()
        LIMIT {TRAIN_N + EVAL_N}
    """
    return client.query(query).result()


def main():
    tables = list_tables()
    rows = fetch_readmes(tables)

    os.makedirs("github_readmes", exist_ok=True)
    count = 0
    with open("github_readmes/human.jsonl", "w") as ftrain, \
         open("github_readmes/human_eval.jsonl", "w") as feval:
        for i, row in enumerate(rows):
            rec = {"repo": row.repo_name, "text": row.content.strip()}
            out = feval if i < EVAL_N else ftrain
            out.write(json.dumps(rec) + "\n")
            count += 1

    print(f"\nwrote {count} readmes: {EVAL_N} eval, {count - EVAL_N} train")
    print("download github_readmes/human.jsonl + human_eval.jsonl from the files panel")
    print("and drop them into ml/data/dataset/github_readmes/")


if __name__ == "__main__":
    main()
