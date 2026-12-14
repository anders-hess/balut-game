# Exact score-category choice after stopping with eight turns left

The earlier score-bridge audit found a costly choice at this boundary. This
experiment tests the policy on an unselected sample rather than tuning a rule
around that loss. At eight turns remaining, keep the incumbent's dice and stop
decision and enumerate every legal field, including scores of zero. For each
field, take the exact integer continuation value with seven turns left. Choose
the largest numerator, retaining the incumbent on an exact tie. There is no
change to rerolls, to the decision to stop, or to any earlier action.

The paired arms are v1, the frozen combined scoring model (including both
late-midgame bridges), and the combined model with only this exact category
choice added. All use the same seeded dice innovations for the first 21 turns
and the same exact seven-turn continuation. Scores are conditional expected
final Big Points, not sampled realised scores. The exact replacement cannot
lose to the combined model on their shared stopped board; it can still lose
to the v1 arm, which may have arrived at a different scorecard. Uncertainty
intervals describe sampling the first 21 turns across games, not uncertainty
in the exact comparisons on an individual stopped board.

Reproduce with Node using the exact batch helper build from the preceding
bridge replication:

```sh
node research/oracle-v58/local-exact-t8-scoring.mjs /path/to/helper
```

The test fails closed on a solver cap, non-exact response, or cold-control
mismatch; it does not rank a mix of exact and estimated options. Batched
offline timings are not app or mobile latency. A live implementation would
need a separate worst-case latency and fallback design. This experiment does
not solve the eight-turn stop/hold decision and does not change the app.

## Results

Fresh full-game prefixes: 2048, seeds 926201000–926203047.
8674 legal scoring options, 10328 canonical worker-local endpoints,
48 matching cold controls, no fallback. About 130.0 seconds wall time
with 8 workers; largest batch took 49.4 seconds (up to 450 inputs).

| Pair | Big Points/game | Approx. 95% paired interval | Higher / lower / equal |
|---|---:|---|---:|
| Combined vs v1 | 0.25717 | [0.19574, 0.31860] | 1126 / 553 / 369 |
| Combined + exact score vs v1 | 0.28599 | [0.22478, 0.34720] | 1246 / 522 / 280 |
| Exact score increment vs combined | 0.02882 | [0.02494, 0.03269] | 477 / 0 / 1571 |

All 477 strict gains were on the last roll (1,782 games); no category
switch on the other 266 stops. The largest gain was +1.13782, choosing
Choice 12 instead of crossing out Straight at seed 926201857. Some of
the next largest gains are in fact scratch-vs-scratch comparisons.
The worst comparison versus v1 was -9.27044, unchanged by exact scoring;
it is a full-prefix realised-dice comparison, not a local action regret.
No claim of dominance versus v1, no proof of optimal stopping, and no
integration. A practical next use is exact training labels for low-value
scoring decisions earlier in midgame; endgame redesign is not needed.
