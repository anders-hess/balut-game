#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
if [[ "${1:-}" == "--reference" ]]; then
  g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
    -DORACLE_TWELVE_INTEGER ../oracle-v47/exact_reachable.cpp -o "$tmp/reference"
  node twelve-turn-frontier.mjs --reference "$tmp/reference"
  exit
fi
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_TWELVE_INTEGER -DORACLE_HOLD_LATTICE ../oracle-v47/exact_reachable.cpp -o "$tmp/twelve"
if [[ "${1:-}" == "--retry" ]]; then
  offsets=$(node twelve-turn-frontier.mjs --retry-offsets)
  pids=()
  paths=()
  for offset in $offsets; do
    p="$tmp/retry-$offset.json"
    paths+=("$p")
    node twelve-turn-frontier.mjs --retry "$tmp/twelve" "$offset" > "$p" &
    pids+=("$!")
  done
  failed=0
  for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
  ((failed == 0))
  node twelve-turn-frontier.mjs --retry-merge "${paths[@]}"
  exit
fi
pids=()
paths=()
for offset in 0 3 6 9 12 15; do
  p="$tmp/$offset.json"
  paths+=("$p")
  node twelve-turn-frontier.mjs "$tmp/twelve" "$offset" > "$p" &
  pids+=("$!")
done
node twelve-turn-frontier.mjs --parity "$tmp/twelve" > "$tmp/parity.json" &
pids+=("$!")
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node twelve-turn-frontier.mjs --merge "$tmp/parity.json" "${paths[@]}"
