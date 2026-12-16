# Joint donor scorecard value for high-pair holds

Instead of valuing Choice alone, use 256 independently generated complete donor cards from the frozen adviser. For a state with k empty cells in a category, copy the last k scores from the same donor in all categories, and evaluate all Big Points and the small-point bonus jointly. This retains some empirical correlation across fields but is not a legal policy continuation or calibrated forecast conditional on the target card. Donors use the frozen adviser (including v1 rather than the exact endgame on their last seven turns). The independent evaluation uses exact7 in both arms. Exhaustive 216/36 last-roll weighting converts each approximate post-score value into an action score. A fixed +0.06 estimated advantage over the incumbent proposes a switch.

Sample at most three distinct games per phase and proposed-switch status by fixed seed/turn hash, from 1,024 held-out game prefixes. Compare only where the incumbent holds either the high pair only or the high pair plus one unique relevant singleton, as defined in the preceding experiment. Evaluate both holds using 40 fresh paired future streams per position and exact immediate dice weights, coalescing equivalent post-score cards and solving the exact tail. 6138 unique boundary states summed per root and 91 cold integer cross-checks. Shared held-out future streams improve paired comparisons; this is not a whole-game lift estimate. Nominal intervals are unadjusted.

Incidence: middle-control 893, middle-switch 44, opening-control 735, opening-switch 1. 1/4 proposed switches had positive held-out estimates, 2 had a nominal interval wholly below zero.

| Seed | Group | Incumbent | Turns | Proxy plus minus pair | Held-out plus minus pair | Approx. 95% |
|---|---|---|---:|---:|---:|---:|
| 932501048 | opening-switch | pair | 23 | 0.07295 | 0.06603 | -0.08393, 0.21598 |
| 932501006 | middle-switch | pair | 13 | 0.21533 | -0.05718 | -0.11267, -0.00170 |
| 932501209 | middle-switch | pair | 18 | 0.12625 | -0.05778 | -0.10288, -0.01268 |
| 932501654 | middle-switch | pair | 13 | 0.08981 | -0.00765 | -0.17886, 0.16357 |
| 932501582 | opening-control | pair | 22 | -0.07397 | -0.05817 | -0.11214, -0.00420 |
| 932501973 | opening-control | pair | 23 | -0.05854 | -0.05701 | -0.10754, -0.00648 |
| 932501028 | opening-control | pair | 28 | -0.05617 | -0.05408 | -0.11834, 0.01018 |
| 932501536 | middle-control | pair | 19 | -0.06319 | 0.01328 | -0.05516, 0.08171 |
| 932501778 | middle-control | pair | 17 | -0.11198 | 0.06874 | 0.01305, 0.12444 |
| 932502020 | middle-control | pair | 15 | -0.01092 | -0.02664 | -0.07448, 0.02121 |

Research only. Do not select or retune rules on this test sample. A change would require new scorecards and paired whole-game validation.

Run: `node local-pair-joint-donor.mjs /path/to/exact-boundary-batch > local-pair-joint-donor.json`.
