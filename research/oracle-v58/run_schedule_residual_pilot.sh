#!/usr/bin/env bash
set -euo pipefail
out=${1:?supply absolute checkpoint directory}
mkdir -p "$out"
cd "$(dirname "$0")"
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o "$out/batch"
run() {
  local mode=$1 step=$2 pids=()
  for i in {0..7}; do
    node schedule-residual-pilot.mjs "$mode" "$out/batch" "$((i*step))" "$(((i+1)*step))" "$out/model.json" > "$out/$mode-$i.jsonl" &
    pids+=("$!")
  done
  for pid in "${pids[@]}"; do wait "$pid"; done
  cat "$out/$mode-"{0,1,2,3,4,5,6,7}.jsonl > "$out/$mode.jsonl"
}
run train 8
node schedule-residual-pilot.mjs fit "$out/train.jsonl" > "$out/model.json"
run test 12
node schedule-residual-pilot.mjs summarize "$out/test.jsonl" > "$out/summary.json"
node schedule-residual-pilot.mjs train "$out/batch" 0 2 > "$out/replay-train.jsonl"
node schedule-residual-pilot.mjs test "$out/batch" 0 2 "$out/model.json" > "$out/replay-test.jsonl"
head -n2 "$out/train.jsonl" | cmp - "$out/replay-train.jsonl"
head -n2 "$out/test.jsonl" | cmp - "$out/replay-test.jsonl"
cat "$out/summary.json"
