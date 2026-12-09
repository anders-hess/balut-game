# Preflight for a bounded exact comparison of two scores

A pairwise score comparison is useful only when both scored successor scorecards can be solved within the budget. Adapt the packed reachable-state counter to the two ten-turn successor boards, then use its result as an admission test for two **cold** exact solves. Use a smaller cap of 125,000 states per successor to exercise both branches. A rejected pair must yield no exact advice, even when only one successor is too large.

Replay the prior 14 deterministic pairs and five known-adverse diagnostic pairs. Reverse input order on alternating rows. Run the exact comparison in cold mode on every pair and check that the number of capped successors matches the preflight. Compare all admitted pair numerators against their previously verified higher-cap values. Use cold mode for this parity test because memo reuse can satisfy a budget that an isolated successor cannot.

Timing records the actual cold solver attempt and each actual count. The proposed preflight route is a *projection* from these timings: add both counts to admitted attempts; for rejected pairs, count only the first if it already exceeds the cap, then avoid the exact calls. This does not measure a deployed pipeline, player latency, or precomputation. Rejected here means under this budget only, not intrinsically unsolvable.

Reproduce with `bash run_eleven_turn_score_pair_preflight.sh`. Verify frozen summary with `node eleven-turn-score-pair-preflight.mjs --frozen`.

## Results

The preflight admitted all **12** pairs that fit and rejected all **seven** that exceeded the cap. It identified the ten capped successors, including three pairs in which the first count alone could reject the comparison. All 24 admitted successor numerators matched their higher-cap references exactly.

- Rejected pairs: median **7.30 s** actual cold attempt vs **0.29 s** measured counting work to reject.
- Admitted pairs: median **5.35 s** cold solve, with **0.25 s** additional median counting work.
- Overall mean: **5.96 s** without preflight vs a projected **3.65 s** with it at this cap.

The improvement comes from refusing slow comparisons sooner, not computing admitted comparisons faster. Twelve is the coverage at the intentionally smaller cap on this cohort, not a coverage forecast elsewhere. Next measure exact precomputation of high-probability score choices before the final roll, without delaying V1 advice on cache misses. No production changes.
