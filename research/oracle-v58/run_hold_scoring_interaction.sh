#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
node frozen-hold-whole-seven.mjs --replay-picks
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o "$tmp/batch"
pids=()
for offset in 0 32 64 96; do
  node hold-scoring-interaction.mjs "$tmp/batch" "$offset" 32 > "$tmp/$offset.jsonl" &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
cat "$tmp/"{0,32,64,96}.jsonl
