#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_HOLD_LATTICE -DORACLE_BEFORE_ROLL ../oracle-v47/exact_reachable.cpp -o "$tmp/lattice"
pids=()
paths=()
for offset in 0 8 16 24 32 40 48 56; do
  p="$tmp/train$offset.json"
  paths+=("$p")
  node opening-exact-tail-fit.mjs --train "$tmp/lattice" "$offset" > "$p" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node opening-exact-tail-fit.mjs --freeze "${paths[@]}" > "$tmp/plan.json"
pids=()
paths=()
for offset in 0 12 24 36 48 60 72 84; do
  p="$tmp/test$offset.json"
  paths+=("$p")
  node opening-exact-tail-fit.mjs --test "$tmp/plan.json" "$tmp/lattice" "$offset" > "$p" &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node opening-exact-tail-fit.mjs --merge "$tmp/plan.json" "${paths[@]}"
