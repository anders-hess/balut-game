#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
node earlier-hold-all.mjs early > "$tmp/early.json" &
early=$!
node earlier-hold-all.mjs middle > "$tmp/middle.json" &
middle=$!
failed=0
wait "$early" || failed=1
wait "$middle" || failed=1
((failed == 0))
node earlier-hold-all.mjs --merge "$tmp/early.json" "$tmp/middle.json"
