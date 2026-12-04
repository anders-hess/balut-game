#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER)
source=../oracle-v47/exact_reachable.cpp
g++ "${base[@]}" "$source" -o "$tmp/legacy"
g++ "${base[@]}" -DORACLE_EXTENDED_INTEGER -DORACLE_COMPACT_REWARD_STATE -DORACLE_WHOLE_TURN_PLAN "$source" -o "$tmp/whole"
if [[ "${1:-}" == "--checks" ]]; then
  node whole-turn-paired-checks.mjs "$tmp/legacy" "$tmp/whole"
else
  node whole-turn-paired.mjs "$tmp/legacy" "$tmp/whole" "$@"
fi
