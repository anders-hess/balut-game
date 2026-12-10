#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
pids=()
paths=()
for offset in 0 32 64 96 128 160 192 224; do
  p="$tmp/$offset.json"
  paths+=("$p")
  node opening-hold-screen.mjs "$offset" > "$p" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node opening-hold-screen.mjs --merge "${paths[@]}"
