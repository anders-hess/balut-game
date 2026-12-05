#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
pids=()
paths=()
for i in 0 100 200 300 400 500; do
  p="$tmp/$i.json"
  paths+=("$p")
  node midgame-score-confirm.mjs "$i" > "$p" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node midgame-score-confirm.mjs --merge "${paths[@]}"
