#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
node earlier-positive-scores.mjs early > "$tmp/early.json" &
early=$!
node earlier-positive-scores.mjs middle > "$tmp/middle.json" &
middle=$!
failed=0
wait "$early" || failed=1
wait "$middle" || failed=1
((failed == 0))
node earlier-positive-scores.mjs --merge "$tmp/early.json" "$tmp/middle.json"
