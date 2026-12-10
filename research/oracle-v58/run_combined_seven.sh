#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o "$tmp/batch"
if (( $# )); then
  node combined-seven.mjs "$tmp/batch" "$@"
else
  seq 0 4 60 | xargs -P "${JOBS:-2}" -I @ bash -c \
    'node combined-seven.mjs "$1/batch" "$2" "$(($2+4))" > "$1/$2.json"' -- "$tmp" @
  node combined-seven.mjs --merge "$tmp"/*.json
fi
