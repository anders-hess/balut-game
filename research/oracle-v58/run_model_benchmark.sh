#!/usr/bin/env bash
set -euo pipefail

mode=${1:-replay}
if (( $# > 1 )); then
  echo 'Usage: bash research/oracle-v58/run_model_benchmark.sh [replay|frozen]' >&2
  exit 2
fi
case "$mode" in
  replay|frozen) ;;
  *) echo 'Usage: bash research/oracle-v58/run_model_benchmark.sh [replay|frozen]' >&2; exit 2 ;;
esac
cd "$(dirname "$0")"

node --input-type=module -e '
  if (+process.versions.node.split(".")[0] < 24) {
    console.error("Use Node.js 24 or newer.");
    process.exit(1);
  }
'
# These validate checked-in evidence; they do not rerun its simulations.
node afterstate-score-audit.mjs --frozen >&2
node afterstate-score-phase-games.mjs --frozen >&2
node oracle-v2-short-tail-parity.mjs --frozen >&2

if [[ $mode == frozen ]]; then
  cat afterstate-score-phase-games-results.json
  exit
fi
if ! command -v g++ >/dev/null; then
  echo 'Replay requires g++ with C++20 support.' >&2
  exit 1
fi

# Rebuild the native solver and generate paired opening/midgame results.
bash run_afterstate_score_phase_games.sh
