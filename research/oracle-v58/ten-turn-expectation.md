# Incremental value of solving the tenth-to-last turn

On 48 fresh V1 prefixes (seeds 812202000–812202047), compare a fully
optimized tenth-to-last turn with playing only that turn as V1 does.
Both arms use the same mathematically optimal final nine turns. For the
baseline, integrate the entire V1 turn with exact ordered-dice weights
and then use the exact before-roll value of each resulting scorecard.
Only the tenth-to-last turn differs. This is not a comparison of sampled
final scores or a measure of whole-game gain.

| Root result at 250,000 states and 16 s timeout | Value |
|---|---:|
| Exact / capped / timed out | 39 / 9 / 0 |
| Strict improvement / tie among solved roots | 33 / 6 |
| Average gain on solved roots | +0.09032 BP |
| First-choice / subsequent decisions on solved roots | +0.03484 / +0.05548 BP |
| Mean across all 48 with a common nine-turn fallback | +0.07338 BP |
| Offline median / p95 across all requests | 4.04 / 8.56 s |

All solved comparisons use exact integer numerators with denominator
7776^29. Five audited baseline successor values matched the cold
turn-start batch exactly (denominator 7776^27). The timing measures
native root calls in eight concurrent offline workers, not fallback
execution or player-device latency. Nine capped roots have **unknown**
regret; zero gain on them is the policy definition when both arms play
the same theoretical nine-turn baseline. This run did not verify that
such a fallback always completes within a separate runtime budget.

Retrospective state cutoffs of 100k and 150k retained 15 and 25 exact
roots and +0.02822 and +0.04230 BP respectively under the same fallback
definition, with no timing claim at those caps. The nominal interval
across boards at the measured 250k budget is +0.05062 to +0.09615 BP.
The lower coverage and higher latency argue against enabling ten by
default. Next: test recovery and latency on an independent capped
cohort, including whether the nine-turn fallback actually completes.

Reproduce with `bash run_nine_turn_expectation.sh --ten`. Run
`node nine-turn-expectation.mjs --ten --frozen` to validate the
[archived per-board data](ten-turn-expectation-results.json). The
original and holdout ninth-turn frozen checks are unchanged.
