# Does a larger exact state budget improve category decisions with eleven turns left?

Reused the 48 previously locked V1 scoring stops (4258881000–4258881047), including every legal category and scratch. This is a paired compute-budget comparison over the same cohort, not a fresh validation cohort. The program regenerates each root, checks its dice, categories, scores and V1 action against the prior archive, and evaluates each ten-turn successor individually using the same cold exact-integer solver as the 25k baseline. For parity this retains the original option order and cap / timeout semantics (30 seconds per successor). The 100k and 250k arms are fixed before executing the cohort. There is no data-dependent filtering or truncation.

Only replace V1 when every successor score at that stop is exact and the best is strictly higher. Exact gains are prospective final Big Points under optimal continuation from the scored card. A fallback retains V1 and counts as zero *policy gain*; the value of genuinely optimal play is unknown if any category is unsolved. Stop/hold decisions and live app are not changed. Timings are descriptive offline shell measurements, not experience in the app. Before measuring, validate the deep solver against archived ten-turn integers.

Reproduce:
```sh
bash run_exact_category_eleven_budget.sh /tmp/category-budget 100000 250000
python3 exact-category-eleven-budget-summary.py /tmp/category-budget
```
Shards persist after each six-root block. Numerator parity is checked across all overlapping solved successors, as well as root identity. Symmetric ties retain V1.

## Results

| States per successor | Exact options / 245 | Fully solved stops / 48 | Exact changes | Gain per start | Conditional gain (solved stops only) |
|---|---:|---:|---:|---:|---:|
| 25k (archived) | 2 | 0 | 0 | 0 | undefined |
| 100k | 72 | 6 | 2 | +0.00827 | +0.06616 |
| 250k | 193 | 32 | 5 | +0.01190 | +0.01785 |

All incomplete options hit the cap, not the timeout. Comparisons among fully solved stops are exact; average lift beyond this cohort is uncertain (nominal paired 95% intervals −0.00452 to +0.02106 at 100k and −0.00223 to +0.02603 at 250k). Conditional means refer to different subsets, not declining quality. The 25k no-op provides no evidence that no better choices exist. At 250k, 35 V1 choices were exact; three partially solved roots had both V1 and an exact challenger, which do not by themselves prove an optimal category.

The five exact changes at 250k were two scratch-to-scratch, one positive-to-positive, one positive-to-scratch, and one scratch-to-positive. Largest gap was +0.28709 expected Big Points, scoring Choice 24 instead of scratching Straight. Raising the cap found 26 additional fully solved stops from 100k, but only three additional exact changes.

Offline decision median/p95: 14.27/19.92 seconds at 100k, 21.78/45.24 seconds at 250k; eight simultaneous workers, not comparable as a speedup against the original two-worker baseline. All 74 lower-cap exact values carried forward unchanged across the respective next budget comparison (two into 100k and 72 into 250k). Additionally reproduced the first two 25k and 250k root outcome rows byte for byte; the archived pair shared/cold compatibility preflight and first ten-turn fixture passed. The full two-arm run took about 5m19s.

The larger budget demonstrably makes additional exact advice possible, but the lift in this first cohort is small. A useful next test would compare reusing solver state across categories versus cold at a matched wall budget on the same roots, with exact parity and the number of provably improved recommendations as endpoints; the original two-category selected-board test did not cover all options on arbitrary stops. No policy adopted.
