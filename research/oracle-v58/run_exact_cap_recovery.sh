#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER -DORACLE_COMPACT_REWARD_STATE -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS ../oracle-v47/exact_reachable.cpp -o "$tmp/single"
pids=()
node exact-cap-recovery.mjs hard "$tmp/single" > "$tmp/hard" &
pids+=("$!")
for i in {0..3}; do
  node exact-cap-recovery.mjs fresh "$tmp/single" "$((i*8))" "$(((i+1)*8))" > "$tmp/fresh.$i" &
  pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p"; done
files=$(printf '%s,' "$tmp"/fresh.?)
node exact-cap-recovery.mjs report "$tmp/hard" "${files%,}"
if [[ $# -ge 1 ]]; then
  cp "$tmp/hard" "$1-hard.json"
  cat "$tmp"/fresh.? > "$1-fresh.jsonl"
fi
