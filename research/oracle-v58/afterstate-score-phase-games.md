# Frozen scoring model: isolate opening versus midgame

Take the afterstate model exactly as fitted in the scoring audit, without refitting or changing its +0.10 predicted-BP switch threshold. Play 768 disjoint dice streams with four strategies: v1, model overrides only with 22–24 turns left, only with 15–18 left, and with both phase windows. These windows are adjacent to the training horizons, not claims about every turn in either phase. The model may only replace a v1 score-now choice with another legal score or scratch (the timing of taking the score and all hold decisions follow v1 on each strategy's own scorecard). Preserve physical dice order and use the same fair innovations at every indexed turn and roll for each strategy.

Replay the first 24 turns on each stream and evaluate the final four as an exact before-roll expectation. The paired endpoint differences use the same mathematically optimal tail on all policies, so the exact tail cannot by itself create a gain. This is a whole-policy game test with the last four turns integrated over future dice, not realized win counts from playing the last four rolls. Positive/negative counts mean a better/worse expected endpoint for that sampled prefix. Use zero differences on unchanged prefixes; intervals are nominal, not simultaneous across the three policy comparisons.

Reproduce with `bash run_afterstate_score_phase_games.sh`; verify frozen summaries and phase isolation with `node afterstate-score-phase-games.mjs --frozen`. No app or default changes.

## Results

| Overrides | Changed streams | Mean final Big Point difference | Nominal 95% interval | Better / worse / tied expected endpoints |
|---|---:|---:|---:|---:|
| Opening only | 205/768 | +0.036 | −0.032 to +0.105 | 110 / 79 / 579 |
| Midgame only | 409/768 | +0.041 | −0.038 to +0.120 | 223 / 177 / 368 |
| Both | 506/768 | +0.079 | −0.019 to +0.178 | 279 / 211 / 278 |

The opening policy did switch often across this full window; the earlier 20-position audit had no opening switches at its two sampled horizons. The direction is encouraging but all intervals include zero. Neither all-phase superiority nor any hold or reroll improvement is established. Freeze this exact policy and run a larger independent set; also inspect score-to-scratch and scratch-to-score separately rather than promoting all moves on their aggregate.
