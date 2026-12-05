#!/usr/bin/env bash
# Independent frozen cohort; exact JSON identity, including attribution.
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
measure() {
  local mode="$1" elapsed
  elapsed=$({ time ORACLE_REPLICATION=1 ORACLE_CONFIRM_CACHE="$mode" bash run_midgame_confirm_exact_games.sh > "$tmp/$mode.json"; } 2>&1) ||
    { printf '%s\n' "$elapsed" >&2; return 1; }
  cmp midgame-confirm-exact-games-replication.json "$tmp/$mode.json"
  printf '%s\n' "$elapsed"
}
# Full runner includes C++ build, both simulation stages, exact tail and merge.
# Sequential runs avoid concurrent timings. Set ORACLE_CHECK_CACHED_ONLY=1
# to verify exact output equivalence without remeasuring the reference.
TIMEFORMAT='%R'
cached=$(measure 1)
reference=""
if [[ "${ORACLE_CHECK_CACHED_ONLY:-0}" != 1 ]]; then reference=$(measure 0); fi
node --input-type=module - "$cached" "$reference" <<'JS'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { availableParallelism, cpus } from 'node:os';
const [cachedRaw, refRaw] = process.argv.slice(2);
const cached = Number(cachedRaw), reference = refRaw ? Number(refRaw) : null;
assert(cached > 0 && (reference === null || reference > 0));
const { design, summary } = JSON.parse(readFileSync('midgame-confirm-exact-games-replication.json'));
console.log(JSON.stringify({
  environment: { node: process.version, os: process.platform, arch: process.arch,
    cpu: cpus()[0]?.model, parallelism: availableParallelism() },
  design, summary, identicalToFrozen: true, workers: design.games / design.block,
  wallSeconds: { cached, reference, speedup: reference === null ? null : reference / cached },
}, null, 2));
JS
