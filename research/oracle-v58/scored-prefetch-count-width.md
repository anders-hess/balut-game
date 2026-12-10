# Count fewer possible next scorecards before solving

Keep the existing exact reachable-state count and estimated cost model, but limit the planning scan to the top two probability-ranked scored successors instead of the top four. Both variants can solve up to two selected candidates, optimize exact roll mass under the same rough runtime budget, and get four measured seconds including the counts. No candidate is selected using realized future dice. This tests whether the time saved by skipping counts outweighs the risk of missing an easier but less likely third or fourth scorecard.

Compare both variants on 40 fresh V1 streams, alternating run order. Verify exact state counts on every gated completion and check all overlapping exact action numerators. Report weighted readiness at the deadline, realized hits under one independent continuation per board, measured elapsed work and planning time. The prefetch and after-score strategy remain research-only; these are neither phone timings nor evidence of better play.

Reproduce with `bash run_scored_prefetch_count_width.sh`; verify frozen summaries and deterministic allocator checks with `node scored-prefetch-count-width.mjs --frozen`.

## Results

All 798 overlapping exact action numerators matched. Counting the top two reduced planning and slightly raised weighted availability on this cohort:

| Horizon | Mean planning, four → two | Mean total work | Weighted readiness | Realized hits |
|---:|---:|---:|---:|---:|
| 9 | 568 → 368 ms | 2.56 → 2.47 s | 46.2% → 48.6% | 9/20 → 12/20 |
| 10 | 938 → 597 ms | 1.71 → 1.55 s | 23.5% → 24.7% | 5/20 → 5/20 |

At ten turns, even the narrower gate skipped solving entirely on 12 of 20 boards; its low mean work is not a typical solve time. The narrower scan is the stronger candidate for the next research benchmark, not a change to the live app. Next try counting the second candidate only after deciding whether to attempt the first, or benchmarking shared work across nearby scorecards.
