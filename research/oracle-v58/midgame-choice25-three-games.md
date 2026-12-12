# Whole-game holdout: hidden Choice 25 vs exactly three Fives or Sixes

The frozen rule changes a V1 decision to bank precisely three Fives (15) or three Sixes (18) to Choice (25), if Choice is open but not displayed. V1 already evaluates Choice; this changes the final category decision, not its legal move set.

- 4,096 new paired streams, seeds 4259461000–4259465095. The intervention can occur on any of the four turns from 18 to 15 remaining, inclusive, on the state actually reached in that arm. V1 plays all earlier moves, and both arms use the same optimal last seven turns, retaining V1 on ties.
- Compare realized final Big Points as primary endpoint, and the difference in exact expected final Big Points at the shared tail boundary as the lower-variance secondary measure. The latter still samples midgame dice.
- Use the same innovation per turn, roll and die position. No effect is possible on pairs where the intervention never fires; those are counted as zero without computing the identical tail twice. Every diverging pair plays to the actual end and must solve every tail decision exactly, with no fallback.
- Report unconditional lifts and conditional wins, losses and worst outcomes. Any experiment remains out of production until decision-quality and release criteria are met.

Reproduce with `bash run_midgame_choice25_three_games.sh`.

## Whole-game results

| Outcome | Mean BP per original game | Approx. 95% interval |
|---|---:|---:|
| Realized score | +0.01221 | −0.00330 to +0.02771 |
| Expected score from the exact seven-turn boundary | +0.00568 | −0.00206 to +0.01342 |

The rule shifted 266 choices in 252 games (6.15%). Realized outcomes were 82 wins, 52 losses and 118 ties among these games; the other 3,844 games were identical by construction. Realized extremes were ±7 BP. That spread includes later dice and is not the expected harm or benefit of one move. At the boundary, 154 differences were positive. All 10,036 realized tail decisions in diverging pairs solved exactly with no fallback.

**Do not enable the rule.** Neither whole-game comparison rules out zero, despite both pointing in the same positive direction. The result is independent of the earlier conditional rollout. If the experiment continues, test a frozen larger replication or evaluate a different broad decision mechanism, rather than tuning on these outcomes.
