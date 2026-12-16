# Did the narrow Sixes 24 rule actually make bad choices?

Replay all seven losing trajectories and the two largest wins from the prior 8,192-game test. Assert each archived trigger (dice, score, turns left and both rows) exactly matches. At that trigger force Choice or Sixes, then follow unchanged frozen V2 in both arms. Use 256 independent paired continuations per scorecard, with disjoint streams starting at 934801000 and common exact final seven turns. This estimates the value of the single choice in that precise scorecard, not the original trajectory or whole-policy impact. The exact dedicated-turn hit chance is a diagnostic only.

| Replay seed | Prior trajectory delta | Fresh Sixes minus Choice | Approx. 95% interval |
|---|---:|---:|---:|
| 934702819 | -1.952 | +0.339 | +0.162, +0.515 |
| 934702312 | -1.812 | +0.603 | +0.408, +0.799 |
| 934705351 | -1.195 | +0.382 | +0.159, +0.606 |
| 934709100 | -0.936 | +0.952 | +0.792, +1.111 |
| 934706912 | -0.515 | +0.668 | +0.492, +0.844 |
| 934707693 | -0.099 | +0.629 | +0.459, +0.799 |
| 934707413 | -0.091 | +0.967 | +0.821, +1.113 |
| 934708509 | +2.469 | +0.616 | +0.462, +0.770 |
| 934707855 | +2.588 | +0.357 | +0.153, +0.562 |

Checked 4,578 deduplicated endpoints with 71 cold matches. All seven realized downswings reversed on fresh trajectories; all nine sampled positions favor Sixes. This does not prove that no unseen position loses: roots are outcome-selected, the estimates depend on frozen continuation, and the intervals are nominal. The candidate is unchanged and still unadopted. The next comparison is on unseen whole-game schedules. Once replicated, prioritize common omkast/hold decisions rather than widening this rare switch post hoc.

Run: `node local-choice-bank-downside.mjs /path/to/exact-boundary-batch > local-choice-bank-downside.json`.
