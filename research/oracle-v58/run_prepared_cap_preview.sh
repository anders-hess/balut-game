#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER -DORACLE_COMPACT_REWARD_STATE -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_STOP_VALUES -DORACLE_WHOLE_TURN_SCORE_VALUES ../oracle-v47/exact_reachable.cpp -o "$tmp/single"
if [[ "${1:-}" == "--check" ]]; then
  ORACLE_NATIVE_PREP="$tmp/single" node --test prepared-cap-preview.checks.mjs
else
  node prepared-cap-preview.mjs "$tmp/single" "${1:-18089}" "${2:-250000}"
fi
