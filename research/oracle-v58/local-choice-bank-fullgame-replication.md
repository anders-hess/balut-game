# Independent whole-game replication: Sixes 24 in place of a Choice bonus

Re-run the unchanged narrow middle-game switch on 16,384 untouched paired dice schedules starting at 934901000. No fit or gate change: only substitute V1's Sixes 24 on the frozen Choice recommendation when the last Choice slot is 21–25 points short, a non-25 Choice score would bank, and Sixes stays attainable but does not bank. Ratios and confidence intervals are based on paired games, not on treating switch events as independent. Every arm has the same exact last seven rounds. This run checked 3,820 deduplicated endpoints and 86 cold matches.

| Candidate minus frozen V2 | Paired games | Estimated final BP/game | Approx. 95% interval | Triggered games |
|---|---:|---:|---:|---:|
| Prior test | 8192 | +0.002223 | +0.000561, +0.003885 | 33 |
| Independent replication | 16384 | +0.001837 | +0.000730, +0.002945 | 63 |
| Pooled (individual paired differences, including zeros) | 24576 | +0.001966 | +0.001043, +0.002889 | 96 |

Replication: 46 positive and 17 negative trajectories, with a changed-game mean of +0.478 BP. The worst trajectory delta was -2.600 (934904470), not a conditional value estimate. Of the prespecified 2,048 V1 comparisons in the replication, the candidate was +0.27180 BP/game [0.21283, 0.33077], frozen V2 was +0.26792 [0.20871, 0.32713], with V1 used only before the exact tail. The large V1 difference is not attributable to this one small change.

Retain the narrow switch as a research candidate: the incremental gain replicated, but it affects roughly 0.39% of games. The earlier conditional downside audit was supportive, not proof against unknown losses. Do not extend the gate or infer that Choice should generally be deferred. No change to production or the draft PR.

Run: `node local-choice-bank-fullgame-replication.mjs /path/to/exact-boundary-batch > local-choice-bank-fullgame-replication.json`. To pool, concatenate the `affected[].delta` values and `games-incidence` zeros per dataset, then use the usual paired mean and sample standard error.
