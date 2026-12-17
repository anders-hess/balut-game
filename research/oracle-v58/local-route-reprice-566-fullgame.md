# Whole-game test of the 5-6-6 hold nomination
17 December 2026. Research only. The frozen matcher changes a last-roll V1 decision only when ranking all one-/two-die holds and stop by V1 BPIV plus +0.15 for a Sixes→Choice scoring route, integrated over current fair dice, would select exactly 5-6-6. No new threshold, no change to scoring. Fast rejection if the target cannot beat V1 under that ranking was verified against exhaustive ranking on 365 deterministic sampled positions.

Compare no timing change, opening-only (22–28 turns left), midgame-only (12–21) and combined variants on 24,576 independent paired schedules (937301000–937325575). Common frozen continuation and exact final seven turns; 4,336 exact states and 96 matching cold checks. Hybrid V1 on prespecified first 2,048 schedules is a descriptive benchmark with the same exact tail. Full-game comparisons include unaffected games as zero, and stats are approximate paired 95% intervals.

| Reroll change vs frozen V2 scoring | Added final BP/game | Approx. 95% | Games with changed decisions |
|---|---:|---:|---:|
| Opening only | +0.001223 | [+0.000211,+0.002236] | 70 |
| Midgame only | +0.000854 | [−0.000690,+0.002398] | 268 |
| Both phases | +0.002074 | [+0.000227,+0.003920] | 337 |

Combined switched 341 times in 1.37% of games. Among affected schedules, 193 improved, 104 worsened and 40 tied, average +0.1512 BP. Largest paired result −3.929 to +6.142 BP. Worst three combined schedules were midgame with 2-3-5-6-6, replacing a four-die hold; these are realized-prefix differences and do not establish a negative conditional value for those particular boards. In the 2,048-game V1 subset, frozen scoring +0.18029 BP/game and full candidate +0.18375 vs V1; the scoring improvement is separate from the tiny hold increment.

First controlled full-game evidence allows continuing with the opening candidate, but it does not prove a general hold improvement or justify deployment. In a separate fresh batch, replicate the opening-only and combined arms without tuning the matcher; keep midgame separate. Independently test the largest losses as conditional decisions. No changes to frozen V2, draft PR or live app.

Run `node research/oracle-v58/local-route-reprice-566-fullgame.mjs <exact-boundary-batch-binary>` using the previous exact integer configuration.
