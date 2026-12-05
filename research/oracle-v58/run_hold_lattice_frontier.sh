#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=(-O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE -DORACLE_ELEVEN_INTEGER)
source=../oracle-v47/exact_reachable.cpp
g++ "${base[@]}" "$source" -o "$tmp/base"
g++ "${base[@]}" -DORACLE_HOLD_LATTICE -DORACLE_CHECK_HOLD_LATTICE "$source" -o "$tmp/opt"
node hold-lattice-frontier-checks.mjs --native="$tmp/opt" >&2
node constant-stop-frontier.mjs "$tmp/base" "$tmp/opt" 0 4 > "$tmp/a.json" &
a=$!
node constant-stop-frontier.mjs "$tmp/base" "$tmp/opt" 4 4 > "$tmp/b.json" &
b=$!
failed=0
wait "$a" || failed=1
wait "$b" || failed=1
((failed == 0))
node constant-stop-frontier.mjs --merge "$tmp/a.json" "$tmp/b.json"
