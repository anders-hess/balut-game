# High pair with an extra threshold die

This screen asks whether to add a singleton four, five, or six to a high pair on the last reroll. The hand must have one pair and three distinct singletons, and exactly one singleton may have a still-open, below-target number field. Only compare positions where the frozen policy already picks one of the two holds. The other actions contribute to frequency only.

2,048 new game prefixes. Opening is 22–28 turns left; middle is 12–21. A deterministic seed/turn hash selects up to four distinct games per phase and incumbent action, before outcomes are evaluated. Counts by group are not independent; a game may contribute to several groups.

| Phase and incumbent | Positions | Distinct games |
|---|---:|---:|
| middle-other | 661 | 524 |
| middle-pair | 1809 | 1215 |
| middle-plus | 159 | 150 |
| opening-other | 283 | 255 |
| opening-pair | 1460 | 1079 |
| opening-plus | 5 | 5 |

All 216 pair-only and 36 pair-plus ordered dice outcomes are exactly weighted. Outcomes that leave the same post-score state are merged after asserting state identity. Each scorecard uses 32 fresh, paired future streams with the same frozen policy and exact seven-turn continuation. Checked 124 cold queries against batched exact values, 8276 distinct endpoints across roots. The earlier continuation and therefore action differences are estimated, not exact.

Positive means keep the singleton. Intervals are approximate and unadjusted. This balanced screen does not estimate full-game lift.

| Group | Seed | Turns left | Pair | Extra | Plus minus pair | Approx. 95% |
|---|---:|---:|---:|---:|---:|---:|
| opening-pair | 931901475 | 24 | 4 | 6 | -0.0435 | -0.1181, 0.0312 |
| opening-pair | 931902094 | 27 | 6 | 5 | 0.0689 | -0.0126, 0.1504 |
| opening-pair | 931901717 | 25 | 5 | 6 | 0.0316 | -0.0465, 0.1097 |
| opening-pair | 931902566 | 23 | 6 | 5 | -0.0155 | -0.0954, 0.0644 |
| middle-pair | 931902488 | 13 | 6 | 4 | -0.0315 | -0.0351, -0.0278 |
| middle-pair | 931902841 | 14 | 6 | 5 | -0.0281 | -0.0525, -0.0037 |
| middle-pair | 931901311 | 12 | 4 | 6 | -0.0667 | -0.1146, -0.0189 |
| middle-pair | 931901473 | 20 | 4 | 5 | -0.0245 | -0.0627, 0.0136 |
| middle-plus | 931902113 | 13 | 5 | 6 | -0.0327 | -0.0982, 0.0327 |
| middle-plus | 931901996 | 14 | 6 | 5 | 0.1848 | 0.0719, 0.2977 |
| middle-plus | 931901905 | 17 | 6 | 5 | -0.0849 | -0.1660, -0.0037 |
| middle-plus | 931901961 | 18 | 6 | 5 | -0.1322 | -0.1919, -0.0725 |
| opening-plus | 931901691 | 24 | 6 | 5 | -0.0736 | -0.2099, 0.0627 |
| opening-plus | 931901724 | 24 | 6 | 5 | -0.0309 | -0.1269, 0.0652 |
| opening-plus | 931901962 | 22 | 6 | 5 | -0.0467 | -0.1625, 0.0691 |
| opening-plus | 931901802 | 23 | 6 | 5 | -0.0783 | -0.2011, 0.0444 |

This is a research-only screen. Replicate any promising switches on disjoint future streams and scorecards before a paired whole-game test; no policy adopted.

Run: `node local-pair-plus-threshold.mjs /path/to/exact-boundary-batch > local-pair-plus-threshold.json`.
