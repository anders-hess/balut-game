# Timed fallback from eleven remaining turns

Instead of specializing the background work to a single final-roll scoring pair, try the complete exact first-decision solver. On 40 new dice streams, replay V1 to eleven turns left. At each subsequent turn, if the attempted exact call is unavailable, keep V1 for that whole turn and try again at the actual next scorecard on the same V1 stream. Stop at the first successful result. This measures a way to get the first exact advice under chosen resource limits, not the rest of the game following that advice.

With eleven and ten left, check exact reachable state count first, with a 1.5 s counting limit; if counting times out, try the solver with remaining time. Use 250k states and a 5 s result cutoff for those two turns. At nine/eight use 150k/100k states and 3.5/2.5 s without the counter. At seven use 250k states and 10 s. A return after cutoff cannot count as exact advice in this route even if an oracle value arrived. A timed-out process is not proof of a state cap. Deadlines are subprocess budgets with a measured end-of-call cutoff; synchronous process teardown or JS overhead can run slightly past them. All runtime measurements are offline with five workers, not phone or browser timings.

For exact calls, report the gain of the best **first** move versus V1's first move assuming optimal continuation from either. This is not a comparison of the whole V1 turn, a whole-game result, or evidence that fallback decisions are optimal. Different horizons are reported separately because the harder boards self-select into later steps. Verify the frozen deadline and fallback accounting with `node eleven-turn-timed-route.mjs --frozen` and reproduce with `bash run_eleven_turn_timed_route.sh`. No app or default solver changes.

## Results

| Turns left | Reached this step | Exact within cutoff | Refused by state cap | Missed deadline | Strictly better first move |
|---:|---:|---:|---:|---:|---:|
| 11 | 40 | 3 | 32 | 5 | 0 |
| 10 | 37 | 17 | 10 | 10 | 7 |
| 9 | 20 | 15 | 0 | 5 | 8 |
| 8 | 5 | 4 | 0 | 1 | 2 |
| 7 | 1 | 1 | 0 | 0 | 1 |

All 40 reached an exact answer by the seven-turn checkpoint, 39 by eight turns, and 35 by nine. The first solved move improved on V1 on 18 boards across the five steps, with no change in optimum at the three solved eleven-turn positions. At ten and nine turns, the mean first-move gain among all solved positions was about +0.021 expected Big Points in both groups. The eleven-turn median call was 0.45 s across all boards because most were rejected by the counter, but 3.95 s among solved boards. The ten-turn median was 3.60 s and its upper tail hit the timeout. No count timed out.

This reconciles why eleven turns can improve decisions under a larger budget, yet provided no first-decision gain at this tighter cap and cutoff in this sample. Starting at eleven is not supported as a default by this experiment. Keep improving the admitted ten-/nine-turn path and measuring the reliability of the all-action output. A true comparative timing study would replay a ten-first baseline on the same board streams rather than inferring it from only the eleven-first route.
