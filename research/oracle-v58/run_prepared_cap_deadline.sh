#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER -DORACLE_COMPACT_REWARD_STATE -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_STOP_VALUES -DORACLE_WHOLE_TURN_SCORE_VALUES ../oracle-v47/exact_reachable.cpp -o "$tmp/single"
pids=()
node prepared-cap-deadline.mjs hard "$tmp/single" > "$tmp/hard" &
pids+=("$!")
for i in {0..3}; do
  node prepared-cap-deadline.mjs fresh "$tmp/single" "$((i*3))" "$(((i+1)*3))" > "$tmp/fresh.$i" &
  pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p"; done
files=$(printf '%s,' "$tmp"/fresh.?)
node prepared-cap-deadline.mjs report "$tmp/hard" "${files%,}"
if [[ $# -ge 1 ]]; then
  cp "$tmp/hard" "$1-hard.jsonl"
  cat "$tmp"/fresh.? > "$1-fresh.jsonl"
fi
