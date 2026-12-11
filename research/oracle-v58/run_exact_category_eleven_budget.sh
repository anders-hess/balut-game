#!/usr/bin/env bash
set -euo pipefail
out=${1:?provide absolute checkpoint directory}
shift
test "$#" -gt 0
mkdir -p "$out"
cd "$(dirname "$0")"
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o "$out/batch"
node eleven-cohort-preflight.mjs "$out/batch"
for cap in "$@"; do
  pids=()
  for offset in 0 6 12 18 24 30 36 42; do
    (node exact-category-eleven-budget.mjs "$out/batch" "$offset" 6 "$cap" \
      > "$out/$cap-$offset.partial" 2> "$out/$cap-$offset.timing"; \
      mv "$out/$cap-$offset.partial" "$out/$cap-$offset.jsonl") &
    pids+=("$!")
  done
  for pid in "${pids[@]}"; do wait "$pid"; done
  for offset in 0 6 12 18 24 30 36 42; do
    cat "$out/$cap-$offset.jsonl"
  done > "$out/$cap.jsonl"
done
