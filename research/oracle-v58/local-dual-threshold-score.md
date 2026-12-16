# Positive scoring: Choice versus a numbered row near competing thresholds

Both rows have space, both earn a positive score on the stopped hand, and both are below their Big Point thresholds. At least one choice immediately earns two category Big Points. The non-closing choice, if any, must leave a free cell and a gap reachable with at most one future maximum for that row. This is an arithmetic feasibility filter, not an estimate of actually rolling that score. Exact, immediate threshold award is verified through the normal scoring code. Choice 25 is excluded.

Use 2,048 new frozen game prefixes. Select at most two scorecards per phase, threshold-closing pattern and incumbent action by a fixed seed/turn hash, one scorecard per game. When a Choice incumbent has multiple qualifying number rivals, select dual closure first, then the lowest remaining gap after scoring, with deterministic tie breaking. This selector is fixed before evaluation.

Each score pair shares 48 fresh future streams, the same frozen adviser until the exact seven-turn boundary, then the same exact integer tail. 1217 distinct boundary states summed per root and 26 cold parity checks. Beyond immediate payout, these are estimated continuation values under the frozen policy, not solved early/midgame decisions or a whole-game lift.

| Group | Positions | Distinct games |
|---|---:|---:|
| middle-both-close-choice | 5 | 5 |
| middle-both-close-number | 4 | 4 |
| middle-choice-only-closes-choice | 33 | 33 |
| middle-choice-only-closes-number | 18 | 16 |
| middle-number-only-closes-choice | 7 | 7 |
| middle-number-only-closes-number | 94 | 90 |
| opening-number-only-closes-number | 1 | 1 |

| Seed | Group | Turns | Switch | Choice / number gaps | Open cells | Rival minus incumbent BP | Approx. 95% |
|---|---|---:|---|---|---|---:|---:|
| 933101567 | middle-both-close-choice | 17 | choice → fours | 21 / 4 | 1 / 1 | -0.36254 | -0.61153, -0.11354 |
| 933101544 | middle-both-close-choice | 12 | choice → fives | 20 / 10 | 1 / 1 | -0.11925 | -0.28953, 0.05103 |
| 933102612 | middle-both-close-number | 12 | sixes → choice | 19 / 18 | 1 / 1 | -0.55988 | -0.86720, -0.25256 |
| 933101460 | middle-both-close-number | 15 | fours → choice | 21 / 16 | 1 / 1 | -0.98421 | -1.29888, -0.66953 |
| 933101706 | middle-choice-only-closes-choice | 13 | choice → sixes | 28 / 48 | 1 / 2 | -1.80536 | -2.04133, -1.56938 |
| 933101279 | middle-choice-only-closes-choice | 16 | choice → sixes | 25 / 42 | 1 / 2 | -1.12326 | -1.56108, -0.68545 |
| 933101297 | middle-choice-only-closes-number | 13 | sixes → choice | 22 / 42 | 1 / 2 | -1.29822 | -1.58437, -1.01207 |
| 933102726 | middle-choice-only-closes-number | 14 | fives → choice | 23 / 25 | 1 / 2 | -0.27673 | -0.58923, 0.03578 |
| 933101371 | middle-number-only-closes-choice | 14 | choice → fives | 49 / 10 | 2 / 1 | -0.23480 | -0.64112, 0.17152 |
| 933102815 | middle-number-only-closes-choice | 13 | choice → fives | 52 / 10 | 2 / 1 | -0.30385 | -0.52756, -0.08015 |
| 933102590 | middle-number-only-closes-number | 15 | sixes → choice | 48 / 18 | 2 / 1 | -0.33637 | -0.68775, 0.01500 |
| 933102951 | middle-number-only-closes-number | 15 | fives → choice | 51 / 5 | 2 / 1 | -1.71195 | -2.01741, -1.40648 |
| 933102239 | opening-number-only-closes-number | 22 | fours → choice | 46 / 16 | 2 / 1 | -2.28162 | -2.75224, -1.81100 |

0 positive and 9 negative nominal intervals exclude zero. Results use intentionally stratified sample quotas and unadjusted intervals. No adopted policy; independent continuation and transfer tests are required before promotion.

Run: `node local-dual-threshold-score.mjs /path/to/exact-boundary-batch > local-dual-threshold-score.json`.
