# Larger independent replication: Choice 25 category policy

Keep the previous whole-game policy frozen. Exactly three Fives or Sixes are replaced by legal, undisplayed Choice 25 only at a V1 scoring decision with 15–18 turns left. Both arms share the same dice innovations and the same exact final seven turns. Ties in that exact segment stay with V1.

Use 8,192 new paired streams, seeds 4259471000–4259479191, disjoint from all discovery, rollout and prior policy cohorts. Compare realized final Big Points as primary and exact expected final Big Points at the seven-turn boundary as secondary. Count the games where the rule never fires as identical. Report the two cohorts separately before any pooled estimate, and do not claim a per-position guarantee. No live changes.

Reproduce with `bash run_midgame_choice25_three_replication.sh`.

## Replication result

| Metric | First 4,096 pairs | Fresh 8,192 pairs | Pooled 12,288 pairs |
|---|---:|---:|---:|
| Realized gain per game | +0.01221 | +0.01270 | +0.01253 |
| Approx. 95% interval | −0.00330 to +0.02771 | +0.00216 to +0.02323 | +0.00381 to +0.02125 |
| Expected gain at common tail boundary | +0.00568 | +0.00839 | +0.00749 |
| Approx. 95% interval | −0.00206 to +0.01342 | +0.00267 to +0.01411 | +0.00288 to +0.01209 |

The fresh cohort triggered 516 changes in 501 games (6.12%). Among triggered games, 135 realized scores rose, 96 fell and 270 tied. The other 7,691 pairs were unchanged by construction. The −8/+7 realized extremes are whole-game outcomes, not root action estimates. There were 19,892 exact decisions in the played tails with no fallback.

The small average gain replicated with the same rule and an identical exact-seven policy in both arms. This is not a guarantee of better advice on every triggered board, nor evidence about holds, reroll timing, or other phases. Keep as a research candidate. Next verify marginal value and downside when combined with the stronger exact-nine/conditional-ten prototype, without changing the app.

Run `node midgame-choice25-replication-check.mjs` to validate seed disjointness, eligibility evidence, and separate and pooled estimates. The rule differs from the original runner only in cohort configuration. Three independent scoring/transition tests also passed.
