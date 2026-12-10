# Defer the second candidate count until it can still help

The eager baseline counts both of the top two probability-ranked scored successors and allocates its solve time using both state counts. The new route counts and considers the most probable board immediately, then counts and considers the second only if at least 400 ms remain. Both routes use the same cost predictor, per-count ceiling, 250k states and four-second elapsed deadline. The trade-off is that lazy planning protects the likely candidate's early compute window, while eager planning can prefer a cheaper second board. Neither route sees the actual successor while choosing.

Compare on 40 fresh streams with alternate run order and six offline workers. Check every admitted result against the independent exact state count and compare all action numerators on candidates both routes finish. Report exact roll-weighted coverage as well as realized hits on one continuation per board. Count elapsed work and total wall time separately; neither measures device latency or player wait time. No runtime or live app changes.

Reproduce with `bash run_scored_prefetch_lazy_count.sh`; verify frozen summaries with `node scored-prefetch-lazy-count.mjs --frozen`.

## Results

All 963 overlapping action numerators matched. Deferring the second count did **not** eliminate any calls: both strategies made 39 counts per horizon (one board at each horizon had only one eligible candidate). It only changed the order of work.

| Horizon | Mean elapsed, eager → lazy | Weighted readiness | Realized hits |
|---:|---:|---:|---:|
| 9 | 2.18 → 2.21 s | 49.3% → 51.6% | 9/20 → 9/20 |
| 10 | 1.59 → 1.57 s | 23.1% → 24.6% | 5/20 → 6/20 |

Mean time spent planning stayed roughly the same: 365→370 ms at nine and 520→532 ms at ten. The modest readiness gain reflects more time for the more probable board before the cutoff, not fewer computations. Do not select a default from this small difference. Next measure exact state reuse across candidates or a genuine one-count policy.
