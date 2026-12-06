#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
pids=()
paths=()
for offset in 0 16 32 48 64 80 96 112; do
  p="$tmp/train$offset.json"
  paths+=("$p")
  node opening-whole-turn.mjs --train "$offset" > "$p" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node opening-whole-turn.mjs --freeze "${paths[@]}" > "$tmp/plan.json"
pids=()
paths=()
for offset in 0 32 64 96 128 160 192 224; do
  p="$tmp/test$offset.json"
  paths+=("$p")
  node opening-whole-turn.mjs --test "$tmp/plan.json" "$offset" > "$p" &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node opening-whole-turn.mjs --merge "$tmp/plan.json" "${paths[@]}"
