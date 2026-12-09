#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_COMPACT_REWARD_STATE)
pack=(-DORACLE_EXACT_INTEGER -DORACLE_PACKED_STATE_KEY)
g++ "${base[@]}" ten-turn-state-count.cpp -o "$tmp/struct"
g++ "${base[@]}" "${pack[@]}" ten-turn-state-count.cpp -o "$tmp/packed"
g++ "${base[@]}" "${pack[@]}" -DORACLE_FLAT_COUNT_KEYS ten-turn-state-count.cpp -o "$tmp/flat"
g++ "${base[@]}" "${pack[@]}" -DORACLE_FLAT_COUNT_KEYS -DORACLE_CHECK_PACKED_STATE_KEY ten-turn-state-count.cpp -o "$tmp/checked"
node ten-turn-packed-count.mjs "$tmp/struct" "$tmp/packed" "$tmp/flat" "$tmp/checked"
