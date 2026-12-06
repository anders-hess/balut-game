#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
common=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE
  -DORACLE_TWELVE_INTEGER -DORACLE_HOLD_LATTICE)
# Timing results come from the normal optimized build; wide-input invariants
# get a separate parity pass under --checked so scan cost isn't benchmarked.
extra=()
if [[ "${1:-}" == "--checked" ]]; then extra+=(-DORACLE_CHECK_DEPTH_LIMBS); fi
if [[ "${1:-}" == "--broad-reference" ]]; then
  g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
    -DORACLE_TWELVE_INTEGER ../oracle-v47/exact_reachable.cpp -o "$tmp/direct"
  node depth-limb-frontier.mjs --broad-reference "$tmp/direct"
  exit
fi
if [[ "${1:-}" == "--broad" ]]; then
  g++ "${common[@]}" -DORACLE_DEPTH_LIMBS ../oracle-v47/exact_reachable.cpp -o "$tmp/adaptive"
  offsets=$(node depth-limb-frontier.mjs --broad-offsets)
  pids=()
  paths=()
  for offset in $offsets; do
    p="$tmp/broad-$offset.json"
    paths+=("$p")
    node depth-limb-frontier.mjs --broad "$tmp/adaptive" "$offset" > "$p" &
    pids+=("$!")
  done
  failed=0
  for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
  ((failed == 0))
  node depth-limb-frontier.mjs --broad-merge "${paths[@]}"
  exit
fi
g++ "${common[@]}" ../oracle-v47/exact_reachable.cpp -o "$tmp/reference"
g++ "${common[@]}" -DORACLE_DEPTH_LIMBS "${extra[@]}" ../oracle-v47/exact_reachable.cpp -o "$tmp/adaptive"
offsets=$(node depth-limb-frontier.mjs --offsets)
pids=()
paths=()
for offset in $offsets; do
  p="$tmp/$offset.json"
  paths+=("$p")
  node depth-limb-frontier.mjs "$tmp/reference" "$tmp/adaptive" "$offset" > "$p" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node depth-limb-frontier.mjs --merge "${paths[@]}"
