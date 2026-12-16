# Whole-game test: postpone a Choice bonus for Sixes 24

Freeze the previously nominated switch before inspecting new games. In the middle only (12–21 turns left), retain V1's Sixes 24 when the frozen research model chooses Choice, Choice has one open slot and needs 21–25 to bank its bonus, the current non-25 Choice score banks the bonus, and Sixes neither banks nor makes its own threshold impossible. All other actions, including stops, holds, and rerolls, remain unchanged. Unit assertions cover the trigger and key exclusions.

Test candidate versus frozen V2 on 8,192 new paired dice schedules (934701000 onward), and separately compare both to V1 before the tail on the first 2,048 prespecified schedules. All arms use the same exact last seven turns; 3,733 per-worker deduplicated endpoints and 80 cold comparisons. Early and middle continuations are sampled; neither V1 contrast measures the deployed V1 endgame.

| Comparison | Paired games | Final BP/game | Approx. 95% interval |
|---|---:|---:|---:|
| Candidate minus frozen V2 | 8192 | +0.00222 | +0.00056, +0.00389 |
| Candidate minus frozen V2, V1 subset | 2048 | -0.00132 | -0.00397, +0.00134 |
| Candidate minus V1 hybrid | 2048 | +0.28406 | +0.22624, +0.34189 |
| Frozen V2 minus V1 hybrid | 2048 | +0.28538 | +0.22747, +0.34329 |

The switch fired once each in 33 games (0.403%). Of those trajectories, 26 had higher and seven had lower exact-conditional endpoint differences. The observed mean on those 33 was +0.552 BP; the largest loss was -1.952. The matched-root tests and this full-game estimate suggest a small positive contribution; rare events make it sensitive to a few draws, and the 2,048-game subset had only four triggers. The subset is part of the full sample, not a replication. Do not equate any single trajectory with that action's expected impact.

Next, replay the worst affected roots and evaluate each choice on new common continuations, independently of the trajectories that selected them. A second full-game sample should be held out for testing any proposed restriction. No general rule or production change is adopted.

Run: `node local-choice-bank-fullgame.mjs /path/to/exact-boundary-batch > local-choice-bank-fullgame.json`.
