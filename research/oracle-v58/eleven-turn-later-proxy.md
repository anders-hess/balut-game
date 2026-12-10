# A faster policy for decisions after the first roll

Keep V1's first action unchanged. For the zero/one-reroll decisions left on that turn, compute the best action against a cheap scorecard continuation model. This isolates a possible improvement previously measured at +0.03531 BP for a fully optimal remaining turn on 32 solved boards.

Use the existing feasible schedule to estimate the value of every possible score on the current board. The one-adaptive-turn version uses category-focused play after this turn; the two-adaptive-turn version allows one more adaptive turn before that fixed schedule. The stop values are exact for the restricted models, not the optimal game. Build a reusable one-reroll Bellman table from the stop values. Retain the V1 action on exact proxy ties.

Compare depth one, depth two, a policy requiring both to propose the same action, and a policy requiring agreement and allowing only one score choice to replace another score choice. None changes V1's initial action. Measure all four policies by exact ordered enumeration for the rest of that turn and the same exact ten-turn continuation after it. No sampled rollout decides the outcome. Validate the Bellman table against the existing restricted evaluator at a representative roll on every board; also require the same table with exact stop values to reproduce the native optimal continuation numerator after V1's first action. All final ratios use denominator `7776^32`.

The test reuses the 32 solved boards, so it is a diagnostic comparison rather than a new holdout or whole-game result. Preparation timings cover building the proxy values and one-reroll decision table offline, not estimating true game impact or player-device performance.

Reproduce with `bash run_eleven_turn_later_proxy.sh`. Verify the frozen result with `node eleven-turn-later-proxy.mjs --frozen`.

## Results

| Policy after unchanged first action | Avg. exact gain vs V1 | Improved / worse / tied | Worst case |
|---|---:|---:|---:|
| One adaptive turn | −0.01111 BP | 16 / 13 / 3 | −0.15453 BP |
| Two adaptive turns | +0.00629 BP | 23 / 5 / 4 | −0.12268 BP |
| Both must agree | +0.00491 BP | 23 / 5 / 4 | −0.12018 BP |
| Both must agree; score to score only | +0.00572 BP | 24 / 3 / 5 | −0.12393 BP |
| Exact optimal play after first action | +0.03531 BP | 31 / 0 / 1 | 0 BP |

All 32 exact true-value replays matched the native after-first numerator, and the proxy action values matched the existing evaluator at both depths on every board. Median offline preparation was 12.4 ms for depth one and 100.8 ms for depth two, under concurrent benchmark load.

The deeper proxy recovered only ~18% of the average exact gain and still made material mistakes. Agreement was not a safeguard against large errors, even when restricted to scoring choices. Do not adopt any variant. Useful follow-up: trace the largest losses to particular later scoring/reroll decisions, and test whether a gate based on the actual category/threshold feature can separate those losses from the small gains on fresh boards.
