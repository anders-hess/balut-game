#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
common=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE
  -DORACLE_TWELVE_INTEGER -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS)
extra=()
if [[ "${1:-}" == "--checked" ]]; then
  extra+=(-DORACLE_CHECK_DEPTH_LIMBS -DORACLE_CHECK_HOLD_LATTICE)
fi
if [[ "${1:-}" == "--retry-reference" ]]; then
  g++ "${common[@]}" ../oracle-v47/exact_reachable.cpp -o "$tmp/reference"
  offsets=$(node depth-limb-frontier.mjs --upper-reference-offsets)
  pids=()
  paths=()
  failed=0
  for offset in $offsets; do
    p="$tmp/$offset.json"
    paths+=("$p")
    node depth-limb-frontier.mjs --upper "$tmp/reference" "$offset" > "$p" &
    pids+=("$!")
  done
  for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
  ((failed == 0))
  node depth-limb-frontier.mjs --upper-reference-merge "${paths[@]}"
  exit
fi
if [[ "${1:-}" == "--retry" ]]; then
  g++ "${common[@]}" -DORACLE_BATCH_UNIT_HOLDS ../oracle-v47/exact_reachable.cpp -o "$tmp/batch"
  offsets=$(node depth-limb-frontier.mjs --upper-offsets)
  pids=()
  paths=()
  failed=0
  for offset in $offsets; do
    p="$tmp/$offset.json"
    paths+=("$p")
    node depth-limb-frontier.mjs --upper "$tmp/batch" "$offset" > "$p" &
    pids+=("$!")
    if ((${#pids[@]} == 4)); then
      for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
      pids=()
    fi
  done
  for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
  ((failed == 0))
  node depth-limb-frontier.mjs --upper-merge "${paths[@]}"
  exit
fi
g++ "${common[@]}" ../oracle-v47/exact_reachable.cpp -o "$tmp/reference"
g++ "${common[@]}" "${extra[@]}" -DORACLE_BATCH_UNIT_HOLDS ../oracle-v47/exact_reachable.cpp -o "$tmp/batch"
offsets=$(node depth-limb-frontier.mjs --offsets)
pids=()
paths=()
for offset in $offsets; do
  p="$tmp/$offset.json"
  paths+=("$p")
  node depth-limb-frontier.mjs "$tmp/reference" "$tmp/batch" "$offset" > "$p" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node depth-limb-frontier.mjs --merge "${paths[@]}"
