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
node eleven-first-cap-input.mjs > "$out/inputs"
python3 eleven-first-cap-retry.py "$out" > "$out/results.jsonl"
python3 eleven-two-cap-diagnostic.py "$out" > "$out/two-cap.jsonl"
python3 eleven-first-cap-report.py "$out/results.jsonl" "$out/two-cap.jsonl"
