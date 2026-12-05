#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
node threshold-opportunity-cost.mjs --archive > "$tmp/archive.json" &
a=$!
node threshold-opportunity-cost.mjs --fresh > "$tmp/sample.json" &
b=$!
failed=0
wait "$a" || failed=1
wait "$b" || failed=1
((failed == 0))
node threshold-opportunity-cost.mjs --merge "$tmp/archive.json" "$tmp/sample.json"
