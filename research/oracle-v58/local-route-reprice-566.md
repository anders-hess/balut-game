# Fresh boards: when is keeping 5-6-6 worthwhile?
17 December 2026. Research only. The previous score-aware discovery pass found three favorable roots holding 5-6-6, but another nominated root lost. Here the nomination formula stays frozen and board selection no longer favors large surrogate gains.

Replay 8,192 new prefixes (937101000–937109191) under frozen scoring and V1 timing. At one roll left, prefilter hands that can hold 5-6-6; then compare the same exact one-/two-die outcomes and stop. The model still proposes the best option from V1 BPIV plus a fixed +0.15 prior on each outcome where frozen scoring selects Choice rather than V1's Sixes. Retain the position only if the resulting challenger keeps 5-6-6. Detected 119 candidate positions: 29 opening and 90 midgame. Rates are counts per prefix, not fractions of distinct games.

Sample up to three distinct boards per phase and per stratum (whether V1's action already provides any such Choice route). Sample by deterministic hash, not surrogate score or rollout outcome, one board per prefix. Only one opening candidate had an existing Choice route. Every selected board is included in the 64-stream control, regardless of earlier 32-stream score. Future seeds 937201000+128 × board index, with same frozen continuation to exact final seven turns on both arms. 11,353 exact endpoints, 162 matching cold cross-checks. The immediate probabilities are exact; early continuation averages are estimates.

| Phase / V1 route | Candidate occurrences | New audited boards | Average final BP delta | Positive point estimates | Nominal individual wins |
|---|---:|---:|---:|---:|---:|
| Opening / no | 28 | 3 | +0.102 | 2 | 2 |
| Opening / yes | 1 | 1 | +0.178 | 1 | 0 |
| Midgame / no | 66 | 3 | +0.084 | 2 | 0 |
| Midgame / yes | 24 | 3 | +0.076 | 3 | 1 |

Eight of ten point estimates positive; three individually nominally positive, none clearly negative. These deliberately stratified averages are not population estimates. The t22 board with 2-3-5-6-6 reproduced the earlier *type* of gain on a different board: +0.136 BP [+.003,+.269] for 5-6-6 over 2-3-5-6. One of the lowest gains (−0.023, nominal interval [−.051,+.005]) bought just 1/36 additional scored Choice. That is not sufficient to tune the gate; nor do these data justify banning switches where V1 has a Choice route.

Next: validate the whole-game effect of the frozen 5-6-6 nomination rule versus unchanged joint scoring and V1 with the same exact tail, on independent schedules. No stopping rule or application changes.

Run `node research/oracle-v58/local-route-reprice-566.mjs <exact-boundary-batch-binary>` using the previous exact integer configuration.
