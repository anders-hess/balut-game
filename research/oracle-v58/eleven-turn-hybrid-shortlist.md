# Two-action Bellman-tail screen, 11 turns left

Test whether it is safer to spend the rollout budget comparing V1 with only one alternative at the first roll, rather than estimating every option and picking the noisiest leader.

- Start with all 32 exactly solved first-roll scorecards from the wide eleven-turn preflight cohort. Sixteen have appeared in earlier calibration and sixteen are separate boards within that same cohort. The eight capped boards are excluded; nothing here measures coverage on those.
- Nominate a single challenger using the ranking of the two-adaptive-turn feasible schedule. Keep V1 without simulating when the best lower bound is tied with V1's. A ranking of lower bounds does not certify the ranking of optimal values.
- For each nomination, estimate the difference under the same V1 continuation until four turns remain, then replace the last four turns with their exact before-roll expectation. Use 256 new shared dice streams per nomination; the fixed first-128 comparison is descriptive and is not an interim stopping rule. A sample mean of at least +0.10 BP and a strictly positive lower endpoint of the nominal paired 95% normal interval are required to override V1.
- Evaluate accepted moves using the same globally optimal continuation for challenger and V1. Re-solve each nominated eleven-turn board with integer action values and require agreement with the pinned exact best, V1 and state count. Independently cold-check selected boundary values against the shared batch.

The confidence interval measures only sampling error for the specified continuation, not error versus optimal continuation. It is not a simultaneous confidence statement across boards. Measurements are offline, not browser or mobile latency.

Reproduce with `bash run_eleven_turn_hybrid_shortlist.sh`. Use `node eleven-turn-hybrid-shortlist.mjs --frozen` to validate the frozen result and policy accounting without compiling.

## Result

| Shared streams per nomination | Avg. absolute gap error across eight nominations | Accepted | Strict improvements / losses vs V1 |
|---:|---:|---:|---:|
| 128 | 0.0680 BP | 0 | 0 / 0 |
| 256 | 0.0606 BP | 1 | 0 / 1 |

The shortlist contained six exact improvements among eight nominations, but the only override was an error. On seed 812300709, scoring Choice 26 looked +0.1334 BP better than V1's hold of two sixes (nominal interval +0.0208 to +0.2460 BP). Under the exact optimal continuation it was **0.1480 BP worse**. The resulting average policy difference on the 32 solved boards was −0.00462 BP. No move was accepted among the 16 separate calibration-unused boards. This experiment does not distinguish continuation bias from a sampling miss on the single false acceptance.

The 256-stream run used 2,640 distinct final-four boundary evaluations and passed 16 independent cold parity checks. Median offline time among nominated boards for nomination and estimation was 1.33 s, excluding truth and parity checks. **Do not adopt the screen**: more samples narrowed the problem but did not make this decision safe. A next test should isolate continuation bias on the false acceptance with a depth sweep, rather than tuning the cutoff around one board.
