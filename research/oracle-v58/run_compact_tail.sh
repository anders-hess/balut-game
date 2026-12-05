#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER)
source=../oracle-v47/exact_reachable.cpp
g++ "${base[@]}" "$source" -o "$tmp/original"
g++ "${base[@]}" -DORACLE_COMPACT_REWARD_STATE "$source" -o "$tmp/compact"
if [[ "${1:-}" == "--checks" ]]; then
  node compact-tail-checks.mjs "$tmp/original" "$tmp/compact"
elif [[ "${1:-}" == "--cross-check" ]]; then
  node compact-tail-crosscheck.mjs "$tmp/original" "$tmp/compact"
else
  node compact-tail-probe.mjs "$tmp/original" "$tmp/compact"
fi
