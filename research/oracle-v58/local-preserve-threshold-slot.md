# Preserve a reachable threshold, or use the slot now?

Both Choice and a number field can take a positive score, neither awards Big Points now, and both thresholds are arithmetically reachable before scoring. One score consumes enough remaining headroom to make its threshold impossible, while scoring in the rival field keeps both arithmetically reachable. We test the fixed hypothesis that preserving both is better. Reachability uses remaining cell count times the maximum raw score; it says nothing about probability. The exact feasibility classification and zero award now are verified through the normal scoring and slot-update code before measuring effects. Choice 25 is excluded.

Use 1,536 new game prefixes. At most two scorecards per phase, incumbent preserves/concedes and threatened row (Choice or number) are selected by a fixed seed/turn hash, one scorecard per game. When several rivals qualify, prioritize a threatened final cell, then lower number deficit after scoring, before collecting any outcome labels. Run 48 paired independent future streams per root, freezing continuation policy up to the exact seven-turn solver. 1520 unique boundary states summed per root and 32 cold integer parity checks. Action values are estimates for the earlier game, not exact answers or whole-game performance.

| Group | Positions | Distinct games |
|---|---:|---:|
| middle-already-preserves-choice | 661 | 403 |
| middle-already-preserves-number | 616 | 494 |
| middle-incumbent-concedes-choice | 22 | 22 |
| middle-incumbent-concedes-number | 887 | 735 |
| opening-already-preserves-choice | 131 | 106 |
| opening-already-preserves-number | 94 | 88 |
| opening-incumbent-concedes-choice | 3 | 3 |
| opening-incumbent-concedes-number | 169 | 168 |

| Seed | Group | Turns | Switch | Choice / number gaps | Open cells | Rival minus incumbent BP | Approx. 95% |
|---|---|---:|---|---|---|---:|---:|
| 933301062 | middle-already-preserves-choice | 15 | fours → choice | 49 / 44 | 2 / 3 | -1.83333 | -2.03991, -1.62676 |
| 933301215 | middle-already-preserves-choice | 16 | fours → choice | 25 / 44 | 1 / 3 | -1.70284 | -2.05330, -1.35238 |
| 933301101 | middle-already-preserves-number | 19 | choice → fours | 100 / 32 | 4 / 2 | -0.15225 | -0.58533, 0.28083 |
| 933301789 | middle-already-preserves-number | 12 | choice → fives | 100 / 50 | 4 / 2 | -0.43566 | -0.56574, -0.30558 |
| 933302515 | middle-incumbent-concedes-choice | 15 | choice → fives | 30 / 50 | 1 / 3 | -0.55350 | -0.87740, -0.22961 |
| 933302109 | middle-incumbent-concedes-choice | 17 | choice → sixes | 28 / 78 | 1 / 4 | 0.18141 | -0.18970, 0.55253 |
| 933301463 | middle-incumbent-concedes-number | 19 | fives → choice | 100 / 45 | 4 / 2 | -0.18630 | -0.48396, 0.11137 |
| 933301523 | middle-incumbent-concedes-number | 13 | fives → choice | 100 / 45 | 4 / 2 | -0.35170 | -0.57070, -0.13269 |
| 933301162 | opening-already-preserves-choice | 25 | fives → choice | 52 / 65 | 2 / 4 | -0.74299 | -1.38588, -0.10010 |
| 933302181 | opening-already-preserves-choice | 22 | fours → choice | 51 / 52 | 2 / 4 | -1.43937 | -2.02206, -0.85668 |
| 933302225 | opening-already-preserves-number | 23 | choice → fives | 100 / 40 | 4 / 2 | -0.25643 | -0.65900, 0.14615 |
| 933301501 | opening-already-preserves-number | 23 | choice → fours | 100 / 36 | 4 / 2 | -0.15933 | -0.63327, 0.31462 |
| 933302449 | opening-incumbent-concedes-choice | 22 | choice → fives | 54 / 45 | 2 / 3 | -0.99004 | -1.61344, -0.36663 |
| 933302103 | opening-incumbent-concedes-choice | 26 | choice → fours | 54 / 52 | 2 / 4 | -0.94215 | -1.56320, -0.32110 |
| 933301822 | opening-incumbent-concedes-number | 26 | fours → choice | 100 / 36 | 4 / 2 | -0.72294 | -1.26592, -0.17997 |
| 933302355 | opening-incumbent-concedes-number | 24 | sixes → choice | 100 / 54 | 4 / 2 | -0.29119 | -0.73810, 0.15571 |

Of the 8 sampled incumbent concessions, preserving both had a positive point estimate on 1; 0 positive and 5 negative nominal intervals excluded zero. Intervals are descriptive and not adjusted for multiple testing. No policy change. If any switches look credible, use untouched game prefixes and futures before selecting a rule.

Run: `node local-preserve-threshold-slot.mjs /path/to/exact-boundary-batch > local-preserve-threshold-slot.json`.
