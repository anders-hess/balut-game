# Decision-weighted shared scorecard value

Protocol fixed before new control labels: train on the same 32 natural boards, but only on the exact best category versus choices within 0.75 Big Points for each possible final hand. Weight those contrasts by `max(0.05, cost)`, normalize per board, mirror signs, and keep ridge at 0.08. Multisets are equally weighted in fitting; exact ordered probabilities are retained in evaluation. This targets consequential mistakes around the best score, not agreement on irrelevant pairs. This is one fixed pilot, not a directly optimized whole-game policy.

Check 32 new natural eight-turn boards at seeds 944001000–944001031 and throw seeds 944101000–944101031, separately with zero and one throw left. Compare all legal top choices and expected BP regret against v1 and frozen v2, including each arm's own scoring after a throw. Exact within the tested position; the sample is not a game-wide guarantee. Advance only if the paired lower bound versus frozen v2 is positive with one roll left and the zero-roll scoring estimate does not regress. Do not adopt on this pilot.

Reproduce: `bash run_top_action_regret.sh > /tmp/top-action-regret.json`.

## Results

32 fresh natural boards produced 32 one-roll and 29 zero-roll decisions. Cold and reversed exact aftercard evaluation agreed on the first new control board and first training board. No change passes the advancement gate:

| Rolls left | Exact best, v1 / v2 / candidate | Candidate first action vs v2, BP | Including own scoring vs v2, BP |
|---|---:|---:|---:|
| 0 | 18 / 20 / 20 | −0.176 [−0.377,+0.026] | −0.176 [−0.377,+0.026] |
| 1 | 24 / 24 / 23 | −0.020 [−0.049,+0.009] | −0.156 [−0.322,+0.010] |

Intervals are approximate paired 95% sample intervals. Scoring changed on 9 of 29 decisions, 3 wins and 6 losses. At one roll, first actions changed on 14 of 32, 6 wins and 8 losses (the exact teacher controls the subsequent score for this comparison). Worst scoring loss: −2.172 BP choosing Full House instead of Balut on seed 944001017. With a roll left on that board the hold was identical, yet the policy lost 1.810 BP due to its poorer subsequent scoring. Worst isolated hold loss: −0.342 BP for holding 226 instead of 2456 on 944001012. Against v1, the own-policy point estimates were −0.167 with zero rolls and −0.143 with one.

Park this model. Don't transfer it to earlier phases, and don't interpret equal exact-best counts on scoring as equal advice. A substantively different next experiment is to preserve frozen scoring and learn only an incumbent-relative correction for stop/holds, weighting action comparisons by their expected BP cost and fixing the continuation in both training and evaluation. No live or draft changes.

Summarize: `python3 top-action-regret-report.py top-action-regret-results.json`.
