# Does sharing solved scorecards improve exact decisions under a time budget?

At the same 48 archived V1 stops with eleven turns left, both arms score all legal categories in the same order, in a single native process per arm per root. The cold process resets its memo for every successor; the shared process retains it under the solver's existing hard-cap and invalidation rules, resets after state-cap failures, and never shares across roots. Both allow 250,000 **new** states per successor, and the shared arm can use prior solved states in addition. This is a joint comparison of achievable coverage and runtime with memo reuse, not equal per-card total memory capacity. Timed runs alternate cold-first and shared-first by root and spawn the same binary on the same host. Time includes process start and solving, not V1-prefix reconstruction, on eight parallel workers.

A per-row resource-limit status is retained, allowing subsequent options to succeed. Every cold result equals the archived individual-process 250k baseline. Every exact numerator common to both modes must match. Verify both solver modes against the archive preflight. Tie retains V1. Only a stop with all options solved qualifies as an optimal scoring recommendation; if not, retain V1 and report zero intervention gain, not zero potential regret. This does not optimize the earlier stop decision or rerolls.

For the retrospective offline deadline analysis, take the cold/shared full result only if its observed end-to-end time is at most 15, 25 or 40 seconds respectively; otherwise that budget's policy retains V1. These were fixed comparison thresholds, not proposed UI latencies; observed runtimes can vary and the cutoff does not itself cancel the worker. Matched budgets do not allow the early use of incomplete rankings. This is a repeat of an existing random cohort, not a fresh validation of a policy.

```sh
bash run_exact_category_eleven_shared.sh /tmp/category-shared
python3 exact-category-eleven-shared-summary.py /tmp/category-shared/results.jsonl /tmp/category-shared/timing.jsonl
```

## Results

Cold solved 193/245 options and 32/48 stops; shared solved 200/245 options and 37/48 stops. All 193 common numerators matched. Shared used a nonempty memo at entry for 133 solved options. Median offline latency fell from 21.84 to 14.21 s; p95 from 51.53 to 46.07 s, and shared was faster on 44/48 stops (median paired speedup 1.57×). It was faster in both processing orders. The shared arm found six exact improvements rather than five. The additional exact improvement at seed 4258881034 was +0.12098 expected BP, scoring Choice 22 instead of scratching Fives.

| Offline matched deadline | Fully solved cold / shared | Proven changes cold / shared | Gain per start cold / shared | Shared minus cold (nominal 95% interval) |
|---|---:|---:|---:|---:|
| 15 s | 14 / 26 | 3 / 5 | +0.00857 / +0.01190 | +0.00333 [−0.00308, +0.00973] |
| 25 s | 25 / 36 | 5 / 6 | +0.01190 / +0.01442 | +0.00252 [−0.00255, +0.00759] |
| 40 s | 32 / 37 | 5 / 6 | +0.01190 / +0.01442 | +0.00252 [−0.00255, +0.00759] |
| No root deadline | 32 / 37 | 5 / 6 | +0.01190 / +0.01442 | +0.00252 [−0.00255, +0.00759] |

Memo reuse improved mathematical coverage and found one additional better choice in this cohort; the measured gain does not establish a meaningful population advantage, and these latencies are not phone measurements. First two value rows reproduced byte-for-byte when reversing the processing order (timings deliberately excluded). No deployment or policy adoption. Next test certificate-safe partial ranking with lower and upper bounds, so an exact challenger can be accepted without wasting effort on options already proven inferior. Keep pairwise domination of V1 separate from a globally certified category.
