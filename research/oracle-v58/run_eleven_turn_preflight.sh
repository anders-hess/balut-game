#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_COMPACT_REWARD_STATE -DORACLE_EXACT_INTEGER)
solver=(-DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE)
g++ "${base[@]}" -DORACLE_PACKED_STATE_KEY -DORACLE_FLAT_COUNT_KEYS ten-turn-state-count.cpp -o "$tmp/count"
g++ "${base[@]}" "${solver[@]}" -DORACLE_ELEVEN_INTEGER -DORACLE_STOP_VALUES -DORACLE_WHOLE_TURN_SCORE_VALUES ../oracle-v47/exact_reachable.cpp -o "$tmp/exact"
if [[ "${1:-}" == --wide ]]; then
  g++ "${base[@]}" "${solver[@]}" -DORACLE_EXTENDED_INTEGER -DORACLE_BEFORE_ROLL ../oracle-v47/exact_reachable.cpp -o "$tmp/deep"
else
  g++ "${base[@]}" "${solver[@]}" -DORACLE_EXTENDED_INTEGER -DORACLE_BEFORE_ROLL -DORACLE_RESEARCH_DEEP_BATCH exact-boundary-batch.cpp -o "$tmp/deep"
fi
node eleven-turn-preflight.mjs "$@" "$tmp/count" "$tmp/exact" "$tmp/deep"
