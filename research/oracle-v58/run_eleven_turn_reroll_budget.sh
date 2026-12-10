#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
# The wrapper only records each Linux process's OS-reported high-water RSS on exit.
# It does not change arithmetic, fallback behavior, or any app code.
cat > "$tmp/rss.cpp" <<'CPP'
#include <cstdio>
#include <cstdlib>
#include <sys/resource.h>
#define main oracle_main
#include "exact_reachable.cpp"
#undef main
int main(int argc, char **argv) {
  std::atexit([] {
    const char* path = std::getenv("ORACLE_RSS_FILE");
    struct rusage usage{};
    if (path && getrusage(RUSAGE_SELF, &usage) == 0) {
      if (auto* f = std::fopen(path, "w")) {
        std::fprintf(f, "%ld\n", usage.ru_maxrss);
        std::fclose(f);
      }
    }
  });
  return oracle_main(argc, argv);
}
CPP
if [[ "${1:-}" == "--reference" ]]; then
  g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
    -DORACLE_ELEVEN_INTEGER -I ../oracle-v47 "$tmp/rss.cpp" -o "$tmp/reference"
  node eleven-turn-reroll-budget.mjs --reference "$tmp/reference" "${2:-eleven-turn-reroll-budget-results.json}"
  exit
fi
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_ELEVEN_INTEGER -DORACLE_HOLD_LATTICE -I ../oracle-v47 "$tmp/rss.cpp" -o "$tmp/lattice"
node eleven-turn-reroll-budget.mjs "$tmp/lattice" 0 1 > "$tmp/a.json" &
a=$!
node eleven-turn-reroll-budget.mjs "$tmp/lattice" 2 3 > "$tmp/b.json" &
b=$!
node eleven-turn-reroll-budget.mjs "$tmp/lattice" 4 5 > "$tmp/c.json" &
c=$!
failed=0
for pid in "$a" "$b" "$c"; do wait "$pid" || failed=1; done
((failed == 0))
node eleven-turn-reroll-budget.mjs --merge "$tmp/a.json" "$tmp/b.json" "$tmp/c.json"
