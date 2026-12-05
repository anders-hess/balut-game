#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE)
source=../oracle-v47/exact_reachable.cpp
g++ "${base[@]}" -DORACLE_EXTENDED_INTEGER "$source" -o "$tmp/old"
g++ "${base[@]}" -DORACLE_ELEVEN_INTEGER "$source" -o "$tmp/new"
node eleven-turn-frontier-checks.mjs --native="$tmp/new" >&2
node eleven-turn-frontier.mjs --verify "$tmp/old" "$tmp/new" > "$tmp/parity.json" &
pids=("$!")
for i in 0 2 4 6; do
  node eleven-turn-frontier.mjs "$tmp/new" "$i" 2 > "$tmp/$i.json" &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node eleven-turn-frontier.mjs --merge "$tmp/parity.json" "$tmp"/[0246].json
