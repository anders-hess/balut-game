# Midgame Full House: out-of-sample risk gates

The previous audit found one reproducible downside when a switch from Fours to Full House consumes the last Full House slot and does not immediately close Fours. That was a downside-selected audit, not a population or subgroup estimate. The two gates below are distinct hypotheses frozen before reading new results:

- **Spare Full House:** apply the previous midgame rule only with at least two unfilled Full House slots, to preserve a later opportunity.
- **Immediate number threshold:** apply the previous midgame rule only if the displaced number score would itself close its Big Point threshold now. The prior audit suggested this subgroup might be safer, despite the immediate score sacrificed.

All four v2 arms share the same turn window (12–21 turns remaining for Full House changes), opening scoring policy, stop/hold policy and late scoring bridge. The fifth arm uses v1 decisions. All arms pair the same fair roll streams in 4,096 disjoint seeded games starting at 930101000 and use identical exact optimal continuation with seven turns left. The reported uncertainty is across paired trajectories, not a proof of per-state optimality. No seed was selected based on measured gain. No variant is used in the live app.

Run `node research/oracle-v58/local-full-house-gates.mjs /path/to/exact-boundary-batch` with the shared exact-seven integer build. The harness asserts exact equality when there was no gate-induced switch and compares shared and cold exact evaluations. Comparisons among gates are research screens; independent replication and downside checks are required before promotion.

## Results (Big Points per game, approximate paired 95% intervals)

| Arm | vs frozen v2 | vs unrestricted midgame | vs v1 | Games switched |
| --- | ---: | ---: | ---: | ---: |
| Frozen v2 | — | — | +0.2714 [0.2307, 0.3121] | — |
| Unrestricted midgame | +0.0059 [−0.0045, 0.0163] | — | +0.2773 [0.2358, 0.3188] | 235 |
| Spare Full House | +0.0056 [−0.0020, 0.0131] | −0.0004 [−0.0078, 0.0071] | +0.2769 [0.2358, 0.3180] | 84 |
| Immediate number | +0.0012 [−0.0065, 0.0088] | −0.0048 [−0.0118, 0.0023] | +0.2725 [0.2314, 0.3137] | 105 |

7,662 deduplicated exact endpoints across workers and 32 shared/cold agreement checks. Both narrower variants still made the new worst switch (seed 930105094, t20 Fours12 to Full House16); the resulting paired prefix and exact continuation gap was −7.578, **not** an estimate of the action's expected loss from that position. Independently resample continuations at this position and match controls before drawing action-level conclusions. Neither gate improved on the unrestricted candidate or reliably beat frozen v2; no adoption. The established v2 gain against v1 remains clear under this common exact tail, but is not phase- or action-level proof. The unrestricted rule stays research-only: direction stayed positive while the third cohort's interval crosses zero.
