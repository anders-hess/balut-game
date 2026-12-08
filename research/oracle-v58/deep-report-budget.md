# Endgame depth versus more rollout paths

The [32-path test](deep-report-benchmark.md) found that extending the exact
ending from seven to eight turns improved displayed gaps but almost doubled
runtime. This follow-up compares eight-turn endings with 16 paths to
seven-turn endings with 32 paths. Seven turns with the same 16 paths is a
control for the depth change. Each 16-path arm uses the first 16 seeded paths
of the 32-path arm. All arms cover the same 127 legal choices on eight
archived positions with 12–14 turns left and independently checked exact
root values. The continuation follows V1 before the exact ending, so the
root reports are still estimates.

| Exact ending | Paths per action | Median / max offline time | Mean absolute gap error | Mean absolute value error | Optimal first choice | Mean exact regret of first choice |
|---|---:|---:|---:|---:|---:|---:|
| Seven | 32 | 20.07 / 33.91 s | 0.11655 BP | 0.28433 BP | 3/8 | 0.04561 BP |
| Seven | 16 | 8.73 / 23.41 s | 0.14794 BP | 0.38761 BP | 3/8 | 0.08628 BP |
| Eight | 16 | 20.68 / 42.94 s | 0.13979 BP | 0.39076 BP | 4/8 | 0.03490 BP |

Gap error averages all differences between pairs of legal actions against
exact truth; exact regret is the loss in exact expected Big Points from
choosing the estimated first action, averaged across boards. The eight-turn,
16-path arm was about 3% slower at the median and slower on seven boards.
All eight reports completed at each requested depth without fallback.
The run cycled arm order across concurrent workers. These are observed
offline timings, not a hard time limit or phone/browser measurements.

At roughly the same median time, more paths with seven exact ending turns
gave about 17% lower gap error than eight with fewer paths. The deeper arm did
pick the exact best more often and showed lower regret on these eight boards,
but was better than seven/32 by exact regret on only three boards (worse on
one; four ties). This small, reused archive is not enough to establish a
better policy. Keep seven/32 as the comparison arm for point reporting; do not
promote the eight/16 choice policy from these results. Compare direct
eight-turn exact play with a seven-turn cutoff separately from report quality.

Reproduce with `bash run_deep_report_benchmark.sh --budget`. Validate the
[frozen results](deep-report-budget-results.json) with
`node deep-report-benchmark.mjs --budget --frozen`. It also verifies the
seven/32 per-board native value digests against the earlier run. The old
same-path result is unchanged and remains verifiable with `--frozen` alone.
No app, deployment, or default solver changes.
