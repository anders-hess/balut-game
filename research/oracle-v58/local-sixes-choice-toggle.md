# Isolating Sixes → Choice in opening and middle

A fresh test of the common scoring difference nominated by the phase factorial: remove only the existing frozen research decision to score Choice when V1 would score Sixes. Compare disabling it in the opening (22–28 rounds left), middle (12–21), or both, using 4,096 disjoint shared dice schedules starting at 934201000. Stop/hold and the 8–11-round bridge stay frozen; all arms use the same exact final seven rounds. This does not add a Choice-25 exception or otherwise fit a new rule.

A positive effect below means reverting to Sixes helps. Estimates are paired approximate 95% intervals. The simulation computes the endpoint value exactly, not the opening or middle strategy. There were 5,528 distinct endpoints summed per worker and 122 cold comparisons.

| Disabled Sixes → Choice | BP/game | Approx. 95% | Games changed | Better / worse / tied | BP on changed games |
|---|---:|---|---:|---|---:|
| Opening only | -0.06171 | -0.08949, -0.03394 | 1173 (28.6%) | 437 / 710 / 2949 | -0.21549 |
| Middle only | -0.06083 | -0.08457, -0.03709 | 1600 (39.1%) | 555 / 1022 / 2519 | -0.15572 |
| Both | -0.13358 | -0.16790, -0.09925 | 2382 (58.2%) | 810 / 1551 / 1735 | -0.22969 |

Interaction (both − middle) − (opening − base): -0.01104 [-0.02954, 0.00747]. Keep the route in the frozen **research** policy; it is a measurable contributor in both phases in this simulator. Do not equate the ablation with a standalone strategy or add it to the factorial gains. The tails range from -8.90 to +7.40 with both routes disabled: prominent counterexamples exist. Replay seeds in JSON are realized-prefix diagnostics, not conditional action values.

A targeted follow-up should compare fresh paired continuations for first eligible Sixes/Choice score decisions and prepartition by the effect of spending a slot: from attainable to impossible versus both still attainable, then near versus far from quota within reachable regimes. Start with a frequency census on independent prefixes, not a threshold selected by these tail outcomes. Estimate single-action differences before evaluating any proposed gate on new whole-game pairs. This also keeps local misjudgments separate from effects of switching strategy multiple times.

Reproduce with `node local-sixes-choice-toggle.mjs /path/to/exact-boundary-batch > local-sixes-choice-toggle.json`. Research only; production and draft PR unchanged.
