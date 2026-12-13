# Replay the exact-nine resource-limit board

Our 512-game combined test saw six state-limit fallbacks in both arms of just one seed, 4259511183. Reconstruct the two original boards, original actions and scores, then replay them with one rule: after 250,000 states, permit a single bounded retry to one million only at nine turns or fewer. On any unresolved action, use the same legal V1 action; do not report an exact impact number. This test is offline and resource counts are not an app latency budget.

Separately test the frozen policy on the first roll at ten and at nine turns in each of 32 new V1 streams. At ten, an unresolved decision stays with V1 without using a fictitious shorter-horizon value for the same decision. At nine, the retry is eligible if the lower state cap was exceeded. Every eighth fresh exact position is recomputed cold with a different cap and numerator parity checked. The first-roller tests are action coverage diagnostics, not a head-to-head score test.

Reproduce with `bash run_exact_cap_recovery.sh exact-cap-recovery`. Exact operation budgets do not change the payoff or action ranking.

## Results

The replay reproduced all six capped decisions and both archived scores. The bounded rescue solved all six instead of falling back. On the fixed dice streams, the two rescued arms finished at 12 and 13 BP versus 13 and 13 BP originally; a higher expected value does not guarantee a better realized result on a particular dice stream. Worst rescued response was about 13.4 seconds in the reserve environment, so this is not a recommendation to block the app with a synchronous retry.

In the 32 fresh streams, nine-turn first rolls solved 32/32 directly (13 strictly better than V1); ten-turn first rolls solved 22/32 directly (seven strictly better), with ten legal, unlabeled-as-exact V1 fallbacks. All 161 cold-rechecked action numerators matched. V1 was used unchanged at the failed roots. No guarantee of universal nine-turn coverage follows from this sample.

Next verify a prepared or worker-based policy: capped ten-turn suggestions fall back safely, and expensive nine-turn recovery may use advance time but cannot present missing point differences as exact. The live app was not changed.
