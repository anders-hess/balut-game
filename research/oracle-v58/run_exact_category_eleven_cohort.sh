#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o "$tmp/batch"
node eleven-cohort-preflight.mjs "$tmp/batch"
node exact-category-ten.mjs "$tmp/batch" 0 1 > "$tmp/ten.jsonl"
head -1 exact-category-ten-results.jsonl | cmp - "$tmp/ten.jsonl"
for start in 0 24; do
  pids=()
  for offset in "$start" "$((start+12))"; do
    node exact-category-eleven-cohort.mjs "$tmp/batch" "$offset" 12 > "$tmp/$offset.jsonl" &
    pids+=("$!")
  done
  for pid in "${pids[@]}"; do wait "$pid"; done
done
cat "$tmp/"{0,12,24,36}.jsonl
