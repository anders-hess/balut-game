#!/usr/bin/env bash
set -euo pipefail
out=${1:?supply absolute checkpoint directory}
mkdir -p "$out"
cd "$(dirname "$0")"
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o "$out/batch"
node forced-category-hold-transfer.mjs parity
pids=()
for i in {0..7}; do
  node forced-category-hold-transfer.mjs measure "$out/batch" "$((i*18))" "$(((i+1)*18))" > "$out/$i.jsonl" &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
cat "$out/"{0,1,2,3,4,5,6,7}.jsonl > "$out/results.jsonl"
node forced-category-hold-transfer.mjs report "$out/results.jsonl" > "$out/report.json"
node forced-category-hold-transfer.mjs measure "$out/batch" 0 2 > "$out/replay.jsonl"
head -n2 "$out/results.jsonl" | cmp - "$out/replay.jsonl"
cat "$out/report.json"
