#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REMOTE="$(git -C "$ROOT" config --get remote.origin.url)"
VERSION="$(grep -o '"version": *"[^"]*"' "$ROOT/extension/src/manifest.json" | head -1 | grep -o '[0-9.]*')"

OUT="$ROOT/releases"
rm -rf "$OUT"
mkdir -p "$OUT"

echo "Building extension..."
(cd "$ROOT/extension" && pnpm run build)

echo "Zipping built extension..."
(cd "$ROOT/extension/dist" && zip -rq "$OUT/slop-alerter-v$VERSION.zip" .)

echo "Cloning fresh source..."
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
git clone -q --depth 1 "$REMOTE" "$TMP/slop-alerter"
rm -rf "$TMP/slop-alerter/.git"
cp "$ROOT/ml/model/model.ftz" "$TMP/slop-alerter/ml/model/model.ftz"

echo "Zipping source..."
(cd "$TMP/slop-alerter" && zip -rq "$OUT/slop-alerter-v$VERSION-src.zip" .)

echo
echo "Deliverables in $OUT:"
ls -lh "$OUT"
