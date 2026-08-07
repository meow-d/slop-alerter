"""Scrape readmes from github repos where claude (the Claude Code bot) wrote
the README, verified via the commits API.

Requires a GITHUB_TOKEN in ml/.env (or env). Outputs:
  dataset/github_readmes/ai.jsonl       (train)
  dataset/github_readmes/ai_eval.jsonl  (holdout, ~10%)

Discovery: github commit search for the Claude Code bot (anthropic noreply
email / committer-name Claude) and for commits tagged with the
"Session: claude-code:" marker, which Claude Code always adds to its commits
even when committed under a human identity. A readme is kept only if EVERY
commit touching it is Claude's -- repos with human-authored README commits
(e.g. "Co-Authored-By: Claude") are rejected.

Resumable: processed repos are recorded in dataset/github_readmes/.done.
"""
import base64
import hashlib
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://api.github.com"
DATA_DIR = Path(__file__).parent / "dataset" / "github_readmes"
DONE_FILE = DATA_DIR / ".done"

SEARCH_QUERIES = [
    "committer-email:noreply@anthropic.com",
    "author-email:noreply@anthropic.com",
    "committer-name:Claude",
    "author-name:Claude",
    '"Session: claude-code"',
]
MAX_REPOS = int(os.environ.get("MAX_REPOS", "2000"))
SEARCH_SLEEP = 3   # search API: 30 req/min with token
REPO_SLEEP = 0.35  # core API: 5000 req/hr with token
MIN_CHARS = 200


def load_token() -> str:
    env = Path(__file__).parent.parent / ".env"
    if env.exists():
        for line in env.read_text().splitlines():
            if line.startswith("GITHUB_TOKEN="):
                return line.split("=", 1)[1].strip()
    return os.environ.get("GITHUB_TOKEN", "")


def api(path: str, accept: str | None = None) -> dict | None:
    req = urllib.request.Request(API + path, headers={
        "Authorization": f"Bearer {token}",
        "Accept": accept or "application/vnd.github+json",
    })
    for _ in range(10):
        try:
            with urllib.request.urlopen(req) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code in (403, 429):
                retry = int(e.headers.get("Retry-After", "60"))
                print(f"  rate limited, sleeping {retry}s")
                time.sleep(retry)
                continue
            return None
    return None


def discover_repos() -> list[str]:
    repos = []
    for q in SEARCH_QUERIES:
        page = 1
        while len(repos) < MAX_REPOS and page <= 10:  # search caps at 1000 results
            data = api(
                f"/search/commits?q={urllib.parse.quote(q)}&per_page=100&page={page}",
                accept="application/vnd.github.cloak-preview+json",
            )
            if not data:
                break
            items = data.get("items", [])
            if not items:
                break
            for it in items:
                repo = it.get("repository", {}).get("full_name")
                if repo and repo not in repos:
                    repos.append(repo)
            print(f"  {q}: {len(repos)} repos (page {page})")
            page += 1
            time.sleep(SEARCH_SLEEP)
        if len(repos) >= MAX_REPOS:
            break
    return repos[:MAX_REPOS]


def get_readme(repo: str) -> tuple[str, str] | None:
    data = api(f"/repos/{repo}/readme")
    if not data:
        return None
    content = base64.b64decode(data["content"]).decode("utf-8", "replace")
    return data["path"], content


def commits_for_path(repo: str, path: str) -> list[dict]:
    quoted = urllib.parse.quote(path)
    data = api(f"/repos/{repo}/commits?path={quoted}&per_page=100")
    return data if isinstance(data, list) else []


def is_claude_commit(c: dict) -> bool:
    msg = c.get("commit", {}).get("message", "")
    if "Session: claude-code:" in msg:
        return True
    for who in (c.get("commit", {}).get("author", {}), c.get("commit", {}).get("committer", {})):
        name = (who.get("name") or "").lower()
        email = (who.get("email") or "").lower()
        if "claude" in name and "anthropic.com" in email:
            return True
    return False


def is_holdout(repo: str) -> bool:
    return int(hashlib.md5(repo.encode()).hexdigest(), 16) % 10 == 0


def append(path: Path, rec: dict):
    with open(path, "a") as f:
        f.write(json.dumps(rec) + "\n")


def done_repos() -> set[str]:
    done = set()
    if DONE_FILE.exists():
        done = set(DONE_FILE.read_text().split())
    for path in (DATA_DIR / "ai.jsonl", DATA_DIR / "ai_eval.jsonl"):
        if path.exists():
            with open(path) as f:
                for line in f:
                    done.add(json.loads(line).get("repo", ""))
    return done


def main():
    global token
    token = load_token()
    if not token:
        print("GITHUB_TOKEN not found in ml/.env -- add one at https://github.com/settings/tokens")
        return
    if not DONE_FILE.parent.exists():
        DONE_FILE.parent.mkdir(parents=True)

    repos = discover_repos()
    print(f"found {len(repos)} repos, scraping readmes...")

    done = done_repos()
    kept = 0
    for i, repo in enumerate(repos):
        if repo in done:
            continue
        try:
            got = get_readme(repo)
            if not got:
                continue
            path, content = got
            if len(content) < MIN_CHARS:
                continue
            commits = commits_for_path(repo, path)
            # 100 hits means the page was full and history may extend further
            if not commits or len(commits) == 100 or not all(is_claude_commit(c) for c in commits):
                continue
            rec = {"repo": repo, "text": content.strip()}
            append(DATA_DIR / ("ai_eval.jsonl" if is_holdout(repo) else "ai.jsonl"), rec)
            kept += 1
        except Exception as e:
            print(f"  error {repo}: {e}")
        finally:
            with open(DONE_FILE, "a") as f:
                f.write(repo + "\n")
            if (i + 1) % 100 == 0:
                print(f"  progress {i + 1}/{len(repos)}, kept {kept}")
            time.sleep(REPO_SLEEP)

    print(f"done, kept {kept} claude-written readmes")


if __name__ == "__main__":
    main()
