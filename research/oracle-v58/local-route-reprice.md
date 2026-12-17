# Does stronger score selection change which dice to hold?
17 December 2026. Research only. Rather than starting with a fixed dice motif, use a previously tested scoring improvement (choosing Choice rather than Sixes) to find new timing or hold disagreements.

## Design
Screen 1,536 natural prefixes, seeds 936901000–936902535. At the final decision before the last roll, include positions where V1 stops or rolls one or two dice. Compare stopping and every legal one-/two-die reroll. Integrate fair dice outcomes exactly. Add a prechosen +0.15 BP *research prior* to the V1 score-now surrogate for each outcome where frozen scoring changes a Sixes recommendation to positive Choice. This is a ranking hypothesis, not a measured value of the route. Without this prior, the V1 action matches or ties the best evaluated option on every inspected root. Both arms use the frozen scorer for actual scoring and the same frozen policy through the exact final seven turns.

Of 7,087 eligible opening and 9,851 midgame positions, only 14 (0.20%) and 58 (0.59%) respectively switch under the proposal. Take six highest surrogate gains per phase, distinct boards and different game seeds. Compare 32 selection and 64 disjoint test continuations per board, starting at 937001000 + 128 × board index. Selection threshold +0.035 BP. 11,590 exact endpoints and 163 matching cold checks. Current-roll odds and final tail are exact; results in between are conditional estimates. The selected-board intervals below are nominal, not adjusted for multiplicity or a population estimate.

## Results
| Phase | Natural board | V1 hold → candidate | Choice-route probability (exact) | Estimated final BP delta, fresh paths |
|---|---|---|---|---|
| Opening | t22, 2-3-5-6-6 | 2-3-5-6 → 5-6-6 | 0 → 11/36 | +0.167 [+0.019,+0.314] |
| Opening | t25, 2-3-5-6-6 | 2-3-5-6 → 5-6-6 | 0 → 14/36 | +0.324 [+0.161,+0.487] |
| Early-middle | t17, 2-2-5-6-6 | 2-2-6-6 → 5-6-6 | 0 → 13/36 | +0.133 [+0.017,+0.249] |

Three of four alternatives selected on the first 32 paths showed nominal gains on control; one remained uncertain (−0.028 BP). The unfiltered surrogate also proposed clearly bad choices: three of the other eight estimates were nominally negative. In one t16 position, holding 5-6-6 increased exact Choice-route probability from 6/36 to 25/36 and still lost −0.170 BP [−0.310,−0.030]. Hence the proposed constant uplift is unsuitable as a standalone rule. The three promising outcomes use the same hold, with two matching dice hands but different reachable scorecards; this is not yet a whole-game improvement.

## Decision
No model or production change. Next, independently sample *all* nominations of 5-6-6 by the same frozen surrogate, not just its top twelve, and validate both phases and adverse cases. Use an end-to-end paired benchmark before considering deployment.

Run `node research/oracle-v58/local-route-reprice.mjs <exact-boundary-batch-binary>` using the previous exact integer configuration.
