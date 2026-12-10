# Timed check: precomputing one Sixes–Choice pair before the last roll

At eleven turns left, follow V1 through the last hold. For each possible hold on a fresh board, select the single Sixes–Choice pair with greatest exact probability mass among disagreements nominated by both feasible schedules. Selection never sees exact final Big Point values. Check both resulting ten-turn scorecards against a 125,000-state cold cap before calling the shared exact solver, then retain the two numerators only if both arrive before the deadline. Switch only on strict exact improvement over V1. A miss or tie leaves V1's score unchanged. Other legal scores are not certified.

Each hold is an isolated **offline counterfactual timing probe**, weighted by exact V1 reachability; branches are not equally likely. The trace measures time through the 9 s wall cutoff, including the recorded plan/setup, native count and solve. Lesser cutoffs replay only results already finished by the relevant time. Exact values use the same optimal ten-turn continuation after both scores. The calculation does not measure asynchronous UI response, concurrent user traffic, a player's thinking time, phone performance, or whole-game improvement. Planning was timed within the whole-turn audit, which can reuse cached candidate computations across alternate branches; it is not an isolated real-time UI timing.

Reproduce with `bash run_eleven_turn_score_pair_deadline.sh`. Check the reported results and abstention/tie cases with `node eleven-turn-score-pair-deadline.mjs --frozen`.

## 48 fresh boards

The relevant disagreement occurred with **1.37%** turn-level probability. With unlimited compute for its one chosen pair per possible hold, this policy could cover **62.03%** of disagreements, or **0.85%** of all turns. Across 45 candidate hold branches on 12 boards, count refused 33; all 12 admitted pairs solved within six seconds. There were no native solver caps or 9 s timeouts after admission.

| Time available | Pairs ready | Weighted share of disagreements | Weighted share of all turns | Expected BP gain per turn |
|---:|---:|---:|---:|---:|
| 1 s | 0 | 0% | 0% | 0 |
| 3 s | 8 | 4.86% | 0.067% | +0.000139 |
| 6 s | 12 | 7.91% | 0.108% | +0.000346 |
| 9 s | 12 | 7.91% | 0.108% | +0.000346 |

All 12 solved pairs favored Choice on this small cohort, not evidence that Choice is always right; prior exact adverse pairs favored Sixes. With a short deadline and this cold state guard, the large theoretical coverage shrinks to near zero. Do not promote this timing policy. Consider broader exact-tail opportunities before spending more compute on this single disagreement type. No app, product, or default solver changes.
