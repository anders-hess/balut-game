# Exact comparison of two final-roll scoring choices

Instead of estimating the value of leaving Choice open, solve just the two scorecards that result from the recommended score and V1's Sixes score. After scoring, exactly ten turns remain in each successor. This gives the true expected Big Point gap under common optimal play without solving every legal move at the current position. It certifies the order **between these two scores only**, not that the winner is globally optimal among all legal actions.

From the previous valuation audit, use all 14 boards with reachable Sixes-to-Choice disagreements, selecting one pair per board in lexicographic action order without reading its exact gap. Attempt each pair with and without sharing the native memo between the two successors, alternating mode order and successor order across boards. Cap each successor at 250,000 new states; if either successor is capped or processing times out, the pair has no verified gap. Never use a partial pair to advise. Compare every solved difference exactly against the frozen independent eleven-turn action numerators.

These are reused, previously solvable boards. Timings are offline, with a concurrent benchmark load, not latency on the player's device. A separate holdout is needed to estimate coverage and decide whether the route is fast enough on hard boards.

Reproduce with `bash run_eleven_turn_exact_score_pair.sh`; verify frozen summaries and exact parity with `node eleven-turn-exact-score-pair.mjs --frozen`.

## Results

The shared and cold modes solved 14/14 selected pairs with exact parity. All 14 lexicographically first pairs happened to favor Choice, so this selection tests numerical correctness and cost but does not estimate how often the agreement proxy should be overruled.

| Mode | Solved | Median latency | P95 latency |
|---|---:|---:|---:|
| Shared memo | 14/14 | 4.28 s | 9.39 s |
| Cold | 14/14 | 5.35 s | 12.51 s |

Median paired speedup was 1.24×. A true two-way comparison works mathematically, but this measured latency is not ready for interactive use. The main cohort did not exercise the cap fallback, so that path still needs targeted checks.

### Deliberately adverse control

As a separate non-representative control, take the lexicographically first known strictly adverse swap on each of the five boards containing one. Both modes solved all five pairs; the exact comparison correctly retained Sixes in each, and shared numerators matched cold and independent frozen gaps. Shared median was 3.92 s vs 4.76 s cold. Reproduce with `bash run_eleven_turn_exact_score_pair.sh --adverse`; validate with `node eleven-turn-exact-score-pair.mjs --adverse --frozen`.

Next test a practical faster route: screen capacity before measuring, and reuse or precompute successor values while the player is still rolling. Keep the score pair comparison explicitly distinct from a complete mathematical ranking. No policy adopted or live app changes.
