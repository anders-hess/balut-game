#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
pids=() paths=()
failed=0
for offset in $(node fourteen-turn-fives-transfer.mjs --offsets); do
  p="$tmp/$offset.json"
  paths+=("$p")
  node fourteen-turn-fives-transfer.mjs "$offset" > "$p" &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
((failed == 0))
node fourteen-turn-fives-transfer.mjs --merge "${paths[@]}"
