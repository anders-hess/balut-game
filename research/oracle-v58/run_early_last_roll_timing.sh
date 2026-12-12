#!/usr/bin/env bash
set -euo pipefail
out=${1:?supply absolute checkpoint directory}
mkdir -p "$out"
cd "$(dirname "$0")"
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o "$out/batch"
node early-last-roll-timing.mjs nominate > "$out/nominees.jsonl"
pids=()
for i in {0..7}; do
  node early-last-roll-timing.mjs measure "$out/batch" "$out/nominees.jsonl" "$((i*6))" "$(((i+1)*6))" > "$out/$i.jsonl" &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
cat "$out/"{0,1,2,3,4,5,6,7}.jsonl > "$out/results.jsonl"
node early-last-roll-timing.mjs report "$out/results.jsonl" > "$out/report.json"
node early-last-roll-timing.mjs measure "$out/batch" "$out/nominees.jsonl" 0 2 > "$out/replay.jsonl"
head -n2 "$out/results.jsonl" | cmp - "$out/replay.jsonl"
cat "$out/report.json"
