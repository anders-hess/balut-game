#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
bin="${ORACLE_BATCH_BINARY:-$tmp/batch}"
if [[ -z "${ORACLE_BATCH_BINARY:-}" ]]; then
  g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER \
    -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_COMPACT_REWARD_STATE -DORACLE_HOLD_LATTICE \
    -DORACLE_BEFORE_ROLL -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE \
    exact-boundary-batch.cpp -o "$bin"
fi
node one-die-stop-calibration.mjs check >&2
node one-die-stop-calibration.mjs roots > "$tmp/roots"
run_shards() {
  local mode="$1" stride="$2" data="$3" i p failed=0
  local pids=()
  for i in {0..7}; do
    node one-die-stop-calibration.mjs "$mode" "$bin" "$data" "$((i*stride))" "$(((i+1)*stride))" > "$tmp/$mode.$i" &
    pids+=("$!")
  done
  for p in "${pids[@]}"; do wait "$p" || failed=1; done
  ((failed==0))
}
run_shards label 10 "$tmp/roots"
node one-die-stop-calibration.mjs fit "$tmp"/label.? > "$tmp/model"
if [[ -n "${ORACLE_MODEL_OUT:-}" ]]; then cp "$tmp/model" "$ORACLE_MODEL_OUT"; fi
run_shards test 128 "$tmp/model"
node one-die-stop-calibration.mjs report "$tmp"/test.?
