#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE ../oracle-v47/exact_reachable.cpp -o "$tmp/lattice"
pids=()
paths=()
offsets=$(node choice25-stop-whole-games.mjs --offsets)
for offset in $offsets; do
  p="$tmp/$offset.json"
  paths+=("$p")
  node choice25-stop-whole-games.mjs "$tmp/lattice" "$offset" > "$p" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node choice25-stop-whole-games.mjs --merge "${paths[@]}"
