# Did the largest losses come from bad reroll choices?
16 December 2026. Research only. The previous 24,576 paired games gave +0.000990 estimated final Big Points/game for releasing the pair of ones, but a single common-roll trajectory is not an action's expected value. This test separates bad luck on the original schedule from losses that persist after averaging.

## Method
Freeze six worst and two best original trajectories among games with one switch, from local-two-pair-ones-fullgame-results.json. Recreate each switch from its original fair stream and assert the stored hand, stage, Full House row and Sixes row match. Compare keeping only sixes with keeping both pairs. Enumerate all 216 and 6 equally likely last-reroll outcomes exactly. Coalesce equal scorecards after the frozen scoring decision. Fork 96 fresh independent paired futures per position (seeds starting 936201000, distinct blocks spaced by 1024), with an identical frozen policy until an exact final seven turns. This measures a **single** choice, not repeated use of the candidate. 12,719 exact boundary calculations; 182 cold evaluations matched. Estimates and nominal 95% intervals reflect continuation sampling only and are not multiplicity-corrected.

| Seed | Original final-value delta | Fresh conditional delta | Approx. 95% |
|---|---:|---:|---:|
| 936112969 | −3.603 | +0.0625 | [−0.0073, +0.1323] |
| 936105759 | −2.635 | −0.0815 | [−0.1459, −0.0170] |
| 936109173 | −2.620 | +0.0412 | [+0.0004, +0.0821] |
| 936112658 | −1.703 | +0.0431 | [+0.0088, +0.0773] |
| 936109344 | −1.665 | +0.0542 | [+0.0202, +0.0882] |
| 936110014 | −1.431 | +0.0561 | [+0.0087, +0.1036] |
| 936123088 | +2.779 | +0.0018 | [−0.0420, +0.0455] |
| 936102336 | +2.797 | +0.0700 | [+0.0016, +0.1383] |

Five of six originally adverse roots turned positive in estimated value; four nominally exclude zero. One retains a nominal negative ~0.0815 BP: 12 turns left, dice 6-1-6-5-1, Full House row 13/9/15/open, Sixes 12/18/open/open. Its Sixes bonus is reachable but 48 short, so abandoning Full House is not automatically justified by keeping the sixes. Another root in the same broad Sixes reachability band is positive; do not install a band-wide gate. Conversely, one of the biggest original wins is essentially flat in expectation.

## Decision
No rule adopted. These extreme-selected roots diagnose failure modes, not frequency or the average policy effect. Next test should decompose the negative root's reroll outcomes by subsequent scoring category and remaining bonus opportunity, then check whether the resulting explanation holds on matched but fresh reachable roots. A gate needs independent full-game validation, not just removal of this one known counterexample.

Run with the same exact integer binary as the natural cohort:
`node research/oracle-v58/local-two-pair-ones-downside.mjs <exact-boundary-batch-binary>`.
