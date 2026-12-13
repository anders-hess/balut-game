#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
bin="${ORACLE_BATCH_BINARY:-$scratch/batch}"
if [[ -z "${ORACLE_BATCH_BINARY:-}" ]]; then
  g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER \
    -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_COMPACT_REWARD_STATE -DORACLE_HOLD_LATTICE \
    -DORACLE_BEFORE_ROLL -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE \
    exact-boundary-batch.cpp -o "$bin"
fi
node slot-competition-audit.mjs check >&2
run_shards() {
  local mode="$1" stride="$2" i p
  local pids=()
  for i in {0..7}; do
    node slot-competition-audit.mjs "$mode" "$bin" "$((i*stride))" "$(((i+1)*stride))" "$scratch/model" > "$scratch/$mode.$i" &
    pids+=("$!")
  done
  local failed=0
  for p in "${pids[@]}"; do wait "$p" || failed=1; done
  ((failed==0))
}
run_shards train 24
node slot-competition-audit.mjs fit "$scratch"/train.? > "$scratch/model"
if [[ -n "${ORACLE_MODEL_OUT:-}" ]]; then cp "$scratch/model" "$ORACLE_MODEL_OUT"; fi
run_shards test 64
node slot-competition-audit.mjs report "$scratch"/test.?
