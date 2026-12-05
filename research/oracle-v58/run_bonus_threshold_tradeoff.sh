#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
node bonus-threshold-tradeoff.mjs earlier > "$tmp/earlier.json" &
a=$!
node bonus-threshold-tradeoff.mjs middle > "$tmp/middle.json" &
b=$!
failed=0
wait "$a" || failed=1
wait "$b" || failed=1
((failed == 0))
node bonus-threshold-tradeoff.mjs --merge "$tmp/earlier.json" "$tmp/middle.json"
