# Combined Choice 25 and exact-nine head-to-head

Freeze the existing research Choice 25 rule: only replace legal V1 scoring of exactly three Fives or Sixes with an available but undisplayed Choice 25, with 15–18 turns left. Compare three arms in 512 new full games (4259511000–4259511511): unchanged V1; V1 with exact-last-nine; and the same exact-last-nine plus the frozen Choice rule. All arms use the same dice innovations per turn, roll and die position. Scorecard changes, deployment and the original draft PR are outside scope.

The exact-first arms retain V1 at ties and use V1 only if an exact decision reaches the fixed resource limit; fallback counts are reported. The policy comparison is based on actual finished Big Points, with paired intervals over game seeds. A separate lower-variance calculation compares optimal remaining value at the start of the final nine on affected games; unresolved pairs are counted and not labeled exact. This secondary measure quantifies the marginal Choice rule, not the overall difference versus V1.

Reproduce with `bash run_midgame_choice25_combined.sh`.

## Results (fresh cohort)

| Contrast | Big Points per game | Approx. paired 95% interval |
|---|---:|---:|
| Exact-first nine vs V1, realized | +0.51563 | +0.33729 to +0.69396 |
| Combined vs V1, realized | +0.51172 | +0.33036 to +0.69307 |
| Combined vs exact-first nine, realized | −0.00391 | −0.04518 to +0.03736 |
| Choice marginal gain at exact nine-turn boundary | +0.01010 | −0.00711 to +0.02731 |

31 of 512 games triggered the rule. For realized combined vs exact-nine, seven scores rose, five fell and 500 tied. All but six of 13,753 computed tail moves were exact, with six state-limit fallbacks and no timeout. The secondary comparison includes 511 games, excluding one capped changed pair. It is not affected by scores realized after the boundary. All interval estimates were independently recomputed; three independent scoring/transition checks passed.

This independent full-game test supports the exact-first late-game improvement over V1. It does not show that enabling the narrow category rule adds value over that stronger baseline. Retain the rule as a research candidate only; the most defensible V2 candidate on this evidence is the exact-first endgame with V1 for earlier play. No production change.
