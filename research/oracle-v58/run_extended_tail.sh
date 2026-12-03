#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER ../oracle-v47/exact_reachable.cpp -o "$tmp/extended"
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER ../oracle-v47/exact_reachable.cpp -o "$tmp/legacy"
g++ -O3 -std=c++20 -DORACLE_REUSE_HOLDS ../oracle-v47/exact_reachable.cpp -o "$tmp/float"
if [[ "${1:-}" == "--checks" ]]; then
  node extended-tail-checks.mjs "$tmp/extended" "$tmp/legacy" "$tmp/float"
else
  node extended-tail-probe.mjs "$tmp/extended" "$tmp/legacy" "$tmp/float" "$@"
fi
