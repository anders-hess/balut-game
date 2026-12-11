#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o "$tmp/batch"
if (( $# )); then
  node midgame-margin-recheck.mjs "$tmp/batch" "$@"
else
  seq 0 16 112 | xargs -P "${JOBS:-4}" -I @ bash -c \
   'node midgame-margin-recheck.mjs "$1/batch" "$2" "$(($2+16))" > "$1/$2.json"' -- "$tmp" @
  node midgame-margin-recheck.mjs summary "$tmp"/*.json
fi
