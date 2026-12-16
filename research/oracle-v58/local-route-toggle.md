# Causal ablation of two scoring routes

The preceding 2,048-game phase diagnostic identified two common first differences with negative conditional whole-policy means: opening Fours → Fives and middle Fives → Fours. Conditional means do not tell us whether the isolated change caused the result. Preselect both routes using the previous dataset only. Disable each separately and together in 4,096 disjoint shared dice schedules. Disabling means retain V1's score action only when the frozen expanded policy would make the specified switch, still following that research policy everywhere else. The opening is 22–28 rounds left; middle is 12–21. Neither the stop/hold rules nor the late bridge change, and the final seven rounds use the same exact solver in all four arms.

Identical endpoint boards are asserted when no intervention fires. Batched integer values cover 377 distinct endpoints summed per worker with 16 cold checks. A positive estimate means disabling the indicated route helps. The pairing yields causal policy comparisons for this simulator, not proofs of optimality. Interaction is (both − middle) − (opening − base). Conditional changed-only estimates are descriptive, not independent confirmation. Fresh seeds make this a test of selected routes, not a basis to choose a new cutoff from the same data.

| Disabled routes | Final BP/game | Approx. 95% | Games changed | Changes | Better / worse / tied | BP on changed games |
|---|---:|---|---:|---:|---:|---:|
| opening | -0.00083 | -0.01072, 0.00906 | 88 | 88 | 46 / 41 / 4009 | -0.03859 |
| middle | -0.00888 | -0.01574, -0.00201 | 104 | 104 | 43 / 53 / 4000 | -0.34961 |
| both | -0.00981 | -0.02184, 0.00222 | 192 | 195 | 89 / 94 / 3913 | -0.20928 |

Interaction: -0.00010 [-0.00047, 0.00026]. For severe trajectories the raw data record the replay seed and first switches. These realized differences are not estimates of action value; a follow-up would resample those scorecards.

Research only. No rule admitted by this test alone; preserve live, main, and draft PR.

Run: `node local-route-toggle.mjs /path/to/exact-boundary-batch > local-route-toggle.json`.
