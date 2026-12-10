# Frozen scoring policy: independent 4,096-stream replication

Same policy, switch threshold (+0.10 predicted Big Points), and phase windows
as the [pilot](afterstate-score-phase-games.md). No fitting or tuning on this set.
Seeds 812410000–812414095 are disjoint from the pilot and training/evaluation
root IDs. Pair all four policies on each dice stream; integrate the last four
turns under a common exact optimum. The table evaluates expected final BP, not
realized wins. There is no reroll-policy or endgame-policy comparison here.

| Override window | Changed streams | Mean final BP vs v1 | Nominal 95% interval | Better / worse / tied endpoints |
|---|---:|---:|---:|---:|
| Opening, 22–24 turns left | 1,103 | +0.0650 | +0.0323 to +0.0978 | 622 / 412 / 3,062 |
| Midgame, 15–18 turns left | 2,155 | −0.0096 | −0.0489 to +0.0297 | 1,114 / 964 / 2,018 |
| Both | 2,688 | +0.0517 | +0.0029 to +0.1005 | 1,439 / 1,164 / 1,493 |

Opening-only improves the average in its three-turn window on this cohort, not
every board or all of early play. It still clears zero after a conservative
Bonferroni correction across the three contrasts, whereas the borderline
combined result does not. Midgame did not replicate the pilot's positive point
estimate. No variant promoted: next isolate scoring changes from intentional
scratches and test separately on fresh streams. Worst observed opening-only
prefix endpoint difference was −8.27 BP; the mean does not bound individual
outcomes.

Run from the repo root:
```bash
bash research/oracle-v58/run_afterstate_score_phase_games.sh --replication
```
The report contains exact signed numerator sums for eight 512-stream blocks,
a common denominator, and complete counts; sums reconcile with the summary.
