#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE -DORACLE_ELEVEN_INTEGER)
source=../oracle-v47/exact_reachable.cpp
g++ "${base[@]}" "$source" -o "$tmp/base"
g++ "${base[@]}" -DORACLE_HOLD_LATTICE -DORACLE_CHECK_HOLD_LATTICE "$source" -o "$tmp/opt"
node hold-lattice-parity.mjs "$tmp/base" "$tmp/opt"
