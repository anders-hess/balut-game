#!/usr/bin/env bash
set -euo pipefail
out=${1:?supply an absolute checkpoint directory}
mkdir -p "$out"
cd "$(dirname "$0")"
flags=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER
  -DORACLE_COMPACT_REWARD_STATE -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE
  -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE)
g++ "${flags[@]}" -DORACLE_RESEARCH_DEEP_BATCH exact-boundary-batch.cpp -o "$out/batch"
g++ "${flags[@]}" ../oracle-v47/exact_reachable.cpp -o "$out/single"
node eleven-cohort-preflight.mjs "$out/batch"
pids=()
for a in 0 6 12 18 24 30 36 42; do
  node exact-category-eleven-shared.mjs "$out/batch" "$a" "$((a+6))" 0 keep > "$out/$a.jsonl" 2> "$out/$a.time" &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
for a in 0 6 12 18 24 30 36 42; do cat "$out/$a.jsonl"; done > "$out/results.jsonl"
for a in 0 6 12 18 24 30 36 42; do cat "$out/$a.time"; done > "$out/timing.jsonl"
node exact-category-eleven-shared.mjs "$out/batch" 0 2 1 keep > "$out/replay.jsonl" 2> "$out/replay.time"
head -n2 "$out/results.jsonl" | cmp - "$out/replay.jsonl"
node exact-category-eleven-shared.mjs "$out/batch" 0 48 0 verify "$out/results.jsonl" "$out/single"
python3 oracle-eleven-reuse-after-cap-summary.py "$out/results.jsonl" "$out/timing.jsonl"
