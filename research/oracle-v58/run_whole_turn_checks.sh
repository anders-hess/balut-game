#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER -DORACLE_COMPACT_REWARD_STATE)
source=../oracle-v47/exact_reachable.cpp
g++ "${base[@]}" -DORACLE_WHOLE_TURN_PLAN "$source" -o "$tmp/whole"
g++ "${base[@]}" "$source" -o "$tmp/reference"
node whole-turn-checks.mjs "$tmp/whole" "$tmp/reference"
