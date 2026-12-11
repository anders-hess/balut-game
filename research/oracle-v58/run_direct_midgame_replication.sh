#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
checkpoint=${1:?provide a dedicated checkpoint directory}
mkdir -p "$checkpoint"
checkpoint=$(realpath "$checkpoint")
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o "$tmp/batch"
for group in 0 4; do
  pids=()
  for ((i=group;i<group+4;i++)); do
    (
      file="$checkpoint/$i.jsonl"
      if [[ ! -f "$file" ]]; then
        node direct-midgame-afterstate.mjs "$tmp/batch" replication "$((i*16))" "$(((i+1)*16))" > "$file.partial"
        mv "$file.partial" "$file"
      fi
      python3 - "$file" "$i" <<'PYTHON'
import json,sys
start=4258871000+16*int(sys.argv[2])
assert [json.loads(x)['seed'] for x in open(sys.argv[1])]==list(range(start,start+16))
PYTHON
    ) &
    pids+=("$!")
  done
  for pid in "${pids[@]}"; do wait "$pid"; done
done
cat "$checkpoint"/{0,1,2,3,4,5,6,7}.jsonl
