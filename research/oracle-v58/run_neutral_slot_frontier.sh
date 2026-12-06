#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
common=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE
  -DORACLE_TWELVE_INTEGER -DORACLE_HOLD_LATTICE)
g++ "${common[@]}" ../oracle-v47/exact_reachable.cpp -o "$tmp/reference"
g++ "${common[@]}" -DORACLE_NEUTRAL_SLOTS ../oracle-v47/exact_reachable.cpp -o "$tmp/neutral"
if [[ "${1:-}" == "--late" ]]; then
  node neutral-slot-frontier.mjs --late "$tmp/reference" "$tmp/neutral"
  exit
fi
node neutral-slot-frontier.mjs --fixtures "$tmp/reference" "$tmp/neutral" > "$tmp/fixtures.json"
pids=()
paths=()
for offset in 0 3 6 9 12 15; do
  p="$tmp/$offset.json"
  paths+=("$p")
  node neutral-slot-frontier.mjs "$tmp/reference" "$tmp/neutral" "$offset" > "$p" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node neutral-slot-frontier.mjs --merge "$tmp/fixtures.json" "${paths[@]}"
