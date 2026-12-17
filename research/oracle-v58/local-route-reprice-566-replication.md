# Independent replication of the score-aware 5-6-6 hold
17 December 2026. Research only. No changes to the selector, +0.15 ranking prior, or continuation. Freeze 49,152 fresh paired schedules (937401000–937450151), with opening-only and midgame-only arms separate, plus both phases. Same exact final seven turns. 4,976 distinct exact boundary evaluations and 112 matching cold checks. Fast selection matched the full option ranking in 723 sampled decisions. Only the sample size and seed start are configurable now; original defaults reproduce the first benchmark.

| Comparison to frozen V2 scoring | First batch, 24,576 | New batch, 49,152 (approx. 95%) | Pooled, 73,728 (approx. 95%) |
|---|---:|---:|---:|
| Opening only | +0.001223 | +0.000414 [−0.000439,+0.001267] | +0.000684 [+0.000022,+0.001345] |
| Midgame only | +0.000854 | −0.000253 [−0.001401,+0.000896] | +0.000116 [−0.000807,+0.001039] |
| Combined | +0.002074 | +0.000003 [−0.001437,+0.001443] | +0.000693 [−0.000447,+0.001833] |

Final expected Big Points per whole game. Pooled intervals use paired sample second moments including zero for unaffected games, and are not adjusted for multiple variants. The new combined arm changed 687 games (1.40%) with 696 switches; 352 improved, 235 worsened and 100 tied. Opening-only changed 158 and midgame-only 531. The combined delta was almost exactly zero despite more winning than losing schedules, because losses could be larger. Largest combined trajectory loss −6.752 and gain +8.585, both with opening switches; magnitude on a single common prefix cannot measure conditional decision quality. The 2,048 prespecified V1 reference gave +0.270 BP/game for unchanged V2 scoring, and +0.263 including the candidate, with same exact tail. That reference is not the isolated hold comparison.

## Decision
The combined gain did not replicate. Opening still points in a positive direction, but the new batch crosses zero and the pooled lower limit barely clears it. Midgame remains unproven. Keep both out of frozen V2 and live app. Next, reconstruct the largest adverse positions by phase and average exact last-roll outcomes with fresh continuations to learn whether the losses are repeatable in expectation.

Run `node research/oracle-v58/local-route-reprice-566-fullgame.mjs <exact-boundary-batch-binary> 49152 937401000`.
