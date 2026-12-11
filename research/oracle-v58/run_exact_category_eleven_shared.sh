#!/usr/bin/env bash
set -euo pipefail
out=${1:?supply an absolute checkpoint directory}
mkdir -p "$out"
cd "$(dirname "$0")"
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o "$out/batch"
node eleven-cohort-preflight.mjs "$out/batch"
pids=()
for offset in 0 6 12 18 24 30 36 42; do
  (node exact-category-eleven-shared.mjs "$out/batch" "$offset" "$((offset+6))" \
    > "$out/$offset.partial" 2> "$out/$offset.timing"; \
    mv "$out/$offset.partial" "$out/$offset.jsonl") &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
for offset in 0 6 12 18 24 30 36 42; do
  cat "$out/$offset.jsonl"
done > "$out/results.jsonl"
for offset in 0 6 12 18 24 30 36 42; do
  cat "$out/$offset.timing"
done > "$out/timing.jsonl"
