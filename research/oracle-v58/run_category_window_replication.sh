#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
checkpoint=${1:?Supply a dedicated checkpoint directory}
mkdir -p "$checkpoint"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o "$tmp/batch"
shard() {
  local start=$1 file="$checkpoint/$1.jsonl"
  if [[ ! -f "$file" ]]; then
    node exact-category-window.mjs "$tmp/batch" "$start" 16 replication > "$file.partial" || return 1
    mv "$file.partial" "$file"
  fi
  python3 - "$file" "$start" <<'PY'
import sys,json
first=4258821000+int(sys.argv[2])
rows=[json.loads(s) for s in open(sys.argv[1])]
assert [r['seed'] for r in rows]==list(range(first,first+16))
assert all(len(r['window']['steps'])==3 and r['initialType'] in ('positive','scratch') for r in rows)
PY
}
for group in 0 64; do
  pids=()
  for delta in 0 16 32 48; do shard "$((group+delta))" & pids+=("$!"); done
  for pid in "${pids[@]}"; do wait "$pid"; done
done
cat "$checkpoint"/{0,16,32,48,64,80,96,112}.jsonl
