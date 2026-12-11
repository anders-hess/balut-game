# Independent exact-seven confirmation for a single midgame switch

The preceding audit showed why measuring a selected switch on its proposal data is not enough. This test asks whether independent confirmation makes the existing frozen rule safer, rather than trying to fit a new scorer.

- Freeze 64 outer games (4258851000–4258851063). In each game, take at most the first V1 scoring decision with 15–18 turns left, V1 scoring positively, and at least two positive categories. Run V1 from the opening. No eligible position is recorded as no change, not dropped from the primary denominator.
- Give the existing pooled 16-scenario scorer its own stream block at 4237861000+32i. Preserve its +0.25 override threshold, its exact-four continuation, and its tie-breaking. Keep at most that one challenger.
- A separate 16-scenario panel at 4237871000+32i accepts that challenger only if mean difference versus V1 is strictly positive. Both arms use the same physical dice and V1 continuation until the exact optimal seven-turn endpoint. No other category is considered on confirmation.
- Another independent 24-scenario panel at 4237881000+32i evaluates the original and the confirmed policy, including all abstentions. Compute paired nominal 95% t intervals using the 64 outer roots as units. Positive/negative counts are based on the test-panel mean per root, not known optimal decisions at the root.

The exact solver is exact only at the seven-turn boundary. The root estimates still depend on the sampled continuations and the common V1 continuation policy before that boundary. This is a fixed one-decision test, not a whole-game result, and it does not address rerolls or scratches. Exact values (including test-panel and confirmation first pairs checked cold) have no estimated fallback. Compute cost for the additional gate is 16 two-arm continuations per proposed switch, not baseline overhead on every root; another 24 pairs per proposal are offline evaluation only.

Reproduce with `bash run_exact7_independent_score_gate.sh > results.jsonl` and `python3 exact7-independent-score-gate-summary.py results.jsonl`. No app logic was changed.

## Results (locked test)

63/64 games had an eligible decision; 10 proposed a switch, all with 18 turns left, and five passed confirmation.

| Contrast | Mean expected final BP per outer game | Nominal paired 95% interval | Positive / negative / tied |
|---|---:|---:|---:|
| Frozen scorer vs V1 | +0.01799 | −0.01999 to +0.05597 | 6 / 4 / 54 |
| Gated scorer vs V1 | +0.00779 | −0.02395 to +0.03953 | 3 / 2 / 59 |
| Gated vs frozen scorer | −0.01020 | −0.03129 to +0.01090 | 2 / 3 / 59 |

The gate filtered out two negative and three positive held-out estimates. It still accepted the largest test-panel loss (−0.50032 BP). This is weak evidence, but it does not support paying for the extra panel; do not adopt. Despite sampling the 15–18 range, later eligible roots were uncommon (51 eligible roots at 18, 10 at 17, one at 16, one at 15), so the observed impact should not be extrapolated to all midgame turns.

400 test/confirmation pairs (800 exact endpoint values) and 20 cold pair checks; 79 seconds wall time for the full initial run in the reserve environment, including compilation and offline evaluation (not app latency).

Next, avoid another small-panel veto. Compare a phase-balanced, deterministic scorecard value model using per-category threshold probabilities and remaining slots, trained with independent expected continuation labels, against the frozen pooled scorer. Keep entire roots disjoint between training and test. Report per phase and test an untouched whole-game cohort only if the independent decision evidence looks promising.
