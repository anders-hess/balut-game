#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o "$tmp/batch"
if (( $# )); then
  node pooled-score-whole-policy.mjs "$tmp/batch" "$@"
else
  last=480
  if [[ "${ORACLE_POOLED_REPLICATION:-0}" == 1 ]]; then last=992; fi
  seq 0 32 "$last" | xargs -P "${JOBS:-4}" -I @ bash -c \
    'node pooled-score-whole-policy.mjs "$1/batch" "$2" "$(($2+32))" > "$1/$2.json"' -- "$tmp" @
  node pooled-score-whole-summary.mjs "$tmp"/*.json
fi
