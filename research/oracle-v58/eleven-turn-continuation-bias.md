# Separating rollout noise from continuation error at eleven turns

A two-action screen falsely accepted Choice 26 over holding two sixes on first-roll board 812300709. The original 256-stream simulation estimated +0.1334 expected final Big Points, but the difference with fully optimal continuation is −0.1480 BP. This audit asks whether the discrepancy persists after increasing the sample and changing continuation depth.

- Use the failed override, the only other nominated action that was exactly worse, and the nominated action with the largest exact gain in the preceding eight-nomination cohort. These are selected diagnostic cases, not a representative sample.
- Use 4,096 new paired streams per board, continuing with V1 until four turns remain, then compute the exact before-roll expectation. On the first 512 of these streams, also measure an alternative that switches from V1 to optimal play at seven turns. Keep both forced first actions fixed and the innovations identical in the overlapping comparison. No gate tuning.
- The paired depth shift measures a change in the *gap*: each action can benefit from a longer optimized tail, so the gap need not move monotonically. Compare both against the pinned full eleven-turn optimum difference. The nominal paired intervals are about Monte Carlo uncertainty for each specified continuation, not a proof of superiority in optimal play.
- Deduplicate boundary scorecards only after V1 play stops and cold-check selected batch numerators. Store block counts and signed first/second moments for repeatable summary arithmetic. Times are offline, not browser measurements.

Reproduce with `bash run_eleven_turn_continuation_bias.sh`; check saved summary with `node eleven-turn-continuation-bias.mjs --frozen`.

## Results (Big Points)

| Board / challenger | Exact gap | Earlier 256, exact four | Fresh 4,096, exact four | Same 512: exact four → seven | Paired depth shift, nominal 95% |
|---|---:|---:|---:|---:|---:|
| 812300709, score Choice 26 | −0.1480 | +0.1334 | +0.0024 | +0.1204 → −0.0059 | −0.1263 [−0.1686, −0.0840] |
| 812300705, hold two threes | −0.0583 | −0.0925 | −0.0284 | −0.0821 → −0.1038 | −0.0216 [−0.0651, +0.0218] |
| 812300729, hold one six | +0.0358 | +0.0095 | +0.0083 | −0.0489 → −0.0479 | +0.0011 [−0.0731, +0.0752] |

For the false override, the larger exact-four sample did not reproduce the original +0.1334 estimate. Yet its interval (−0.0259 to +0.0307 BP) still misses the exact −0.1480 gap. The common-dice depth comparison also moved the estimate by −0.1263 BP. Together these results implicate both sampling noise and which policy plays the remaining turns, on this board. Seven exact tail turns do **not** make this estimate exact: their 512-path interval (−0.0643 to +0.0525 BP) also misses the fully optimal gap. Neither control exhibits a clear paired depth shift.

All batches completed, and 12 cold boundary checks matched numerators. The runs processed 9,433 distinct boundary keys for depth four and 1,302 for depth seven across the three boards; median offline time was 14.58 s and 12.07 s, respectively, in concurrent workers at different sample budgets. This is diagnostic only; keep V1 when an exact fallback is unavailable. A useful next test is to optimize the rest of the current turn for each finalist under a shared continuation and validate that ranking on independently chosen boards, not simply buy more rollouts under the same V1 policy.
