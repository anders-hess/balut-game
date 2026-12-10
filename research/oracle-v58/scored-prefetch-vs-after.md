# Does one-turn-ahead preparation beat waiting for the actual score?

Compare two measured strategies on the same 32 fresh V1 streams. After-only starts when the current turn's actual score is known. Ahead starts from the current first roll and probability-ranks the two most likely next scorecards without using subsequent dice or the known real successor. Prepare these in sequence with a 6 s ceiling and reject stale boards. Alternate run order with after-only to limit timing-order bias. On completed matching paths, compare all first-roll exact action numerators with the after-only result.

Replay three assumed head starts and four post-score windows from the offline timing records. A combined route takes a finished matching ahead result immediately; otherwise it cancels speculative work and starts the after-only calculation. Canceled processes, resumed partial work, actual user think times and browser resource contention are not measured. The combined numbers are a replay of independently timed calls, not observed in-app coverage. The ahead-time cost is elapsed runnable preparation time during the assumed window, not CPU utilization or battery consumption. No default, UI or app changes.

Reproduce with `bash run_scored_prefetch_vs_after.sh`; verify frozen data and deadline/match edge cases with `node scored-prefetch-vs-after.mjs --frozen`.

## Results

| Next horizon | By 1 s after score: after only → with 6 s head start | By 2.5 s | By 5 s | Mean speculative elapsed budget |
|---:|---:|---:|---:|---:|
| 9 | 1/16 → 12/16 | 9/16 → 13/16 | 15/16 → 15/16 | 4.20 s |
| 10 | 1/16 → 5/16 | 4/16 → 7/16 | 9/16 → 10/16 | 5.21 s |

All 454 compared action numerators matched. A 2.5 s head start got only six and one exact reports ready at scoring respectively. Its combined coverage at 2.5 s after scoring was unchanged for both horizons in this sample. Starting early mainly shifts latency rather than expanding long-window coverage; the bigger benefit at nine currently spends seconds in the background. Do not select this as a default from these data. Next test an admission or scheduling rule that spends less work per useful completed report.
