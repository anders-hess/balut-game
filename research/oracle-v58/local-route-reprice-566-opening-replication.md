# The narrow 5-6-6 opening switch did not replicate clearly
17 December 2026. Research only. Run the same immutable matcher: 22–28 turns left, one reroll, hand 2-3-5-6-6, V1 holds 2-3-5-6, and the score-aware ranker with +0.15 Sixes→Choice prior nominates 5-6-6. No midgame changes, identical frozen scorer and exact final seven turns on both arms.

49,152 fresh paired schedules (937701000–937750151), 3,872 exact boundary states, 91 matching cold checks. No change to source or thresholds from first benchmark.

| Sample | Final BP/game delta | Approximate paired 95% | Games switched |
|---|---:|---:|---:|
| First, 49,152 | +0.000589 | [+0.000044,+0.001135] | 90 |
| Fresh, 49,152 | +0.000155 | [−0.000448,+0.000757] | 87 |
| Pooled, 98,304 | +0.000372 | [−0.000034,+0.000778] | 177 |

Fresh 87 affected: 58 won, 28 lost, 1 tied; mean +0.0874 BP [−0.2544,+0.4292]. Worst paired result −6.224 (937713591), best +3.811. Pooled: 112 wins, 54 losses and 11 affected ties (most games untouched); frequency 0.18%. These are final-value differences of individual paired schedules, not exact decision values. Removing the largest gain and loss symmetrically gives +0.000373 [+0.000006,+0.000740]; removing only the largest gain yields +0.000310 [−0.000078,+0.000697]. These are descriptive sensitivity checks and cannot replace the prespecified full sample. The 2,048-game hybrid V1 reference gave +0.244 BP/game for unchanged improved scoring and +0.243 with the narrow hold; it does not establish a hold gain.

Decision: keep out of V2 and live app. A positive point estimate on such a rare trigger is not enough. Do not tune the hand gate again against these outcomes. Change method rather than run another subgroup chosen after looking at the data: estimate how much each reached scorecard contributes to the actual last-roll value gap, instead of assigning the same +0.15 to every category transition.

Run `node research/oracle-v58/local-route-reprice-566-opening-pocket.mjs <exact-boundary-batch-binary> 49152 937701000`.
