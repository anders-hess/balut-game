#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER ../oracle-v47/exact_reachable.cpp -o "$tmp/legacy"
compact=()
if [[ "${1:-}" == "--compact" ]]; then
  shift
  compact=(-DORACLE_COMPACT_REWARD_STATE)
  set -- "${1:-16}" "${2:-597000}" "${3:-100000}" "${4:-12000}" compact
fi
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER "${compact[@]}" ../oracle-v47/exact_reachable.cpp -o "$tmp/extended"
if [[ "${1:-}" == "--checks" ]]; then
  node extended-paired-checks.mjs "$tmp/legacy"
else
  node extended-paired-benchmark.mjs "$tmp/legacy" "$tmp/extended" "$@"
fi
