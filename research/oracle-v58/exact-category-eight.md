# Exact category selection at the observed eight-turn stop

Offline fixed block of 128 games, 4258781000–4258781127 inclusive, four shards of 32. Play v1 from the empty card through its actual SCORE_NOW action with eight turns remaining. Include early stops and scratches. Confirm the category with the regular recommend entrypoint. At that stop, enumerate every open category, compute its legal small-point score (including zero), fill its designated column, and require seven remaining slots. Evaluate all aftercards from the same root in a shared integer batch. Require the first root per shard to match a cold solve for every category.

The target is expected **total final Big Points**. The integer solver adds secured category points, Balut points and total-small-point bonus to the optimal future increments before emitting the signed before-roll numerator (exact-integer-tail.inc, beforeRollNumerator; exact_reachable.cpp, secured). Each successor value must be at least its already banked totalBig from the game scorer. The denominator is 7776^21, with no extra factor for the known dice. Compare integer numerators. Keep v1 whenever it maximizes; otherwise select the first exact maximizer in game category order. Only strict improvements count as changes. The observed stop and its preceding holds remain v1 decisions. The seven future turns use optimal adaptive play.

The exploratory control applies the existing pickScoring aftercard heuristic (archived threshold 0.10) to the identical stops, outside its original evaluation context. All its choices are scored with the same reference values. No fitting or tuning.

```sh
bash research/oracle-v58/run_exact_category_eight.sh > /tmp/category-eight.jsonl
cmp /tmp/category-eight.jsonl research/oracle-v58/exact-category-eight-results.jsonl
python3 research/oracle-v58/exact-category-eight-summary.py /tmp/category-eight.jsonl
```

The fixture stores category names, small points and exact numerators in parallel arrays, and indices for v1, the chosen maximizer and the heuristic. Root sampling uncertainty is summarized with nominal paired t intervals across seeds. Individual conditional expectations use integer arithmetic.

## Results

All 128 stops and 512 legal category values solved. Exact selection gained +0.042535 expected final BP per start, nominal paired 95% interval [+0.024768,+0.060302]. It changed 38/128 (29.7%) and agreed on 90. Every maximum was unique. Of the 128 v1 stops, 80 were positive and 48 scratches.

| Strict change from v1 | Count | Sum of gains BP | Mean per change BP |
|---|---:|---:|---:|
| Positive to positive | 14 | 2.30523 | 0.16466 |
| Positive to scratch | 1 | 0.10473 | 0.10473 |
| Scratch to positive | 11 | 1.95466 | 0.17770 |
| Scratch to scratch | 12 | 1.07986 | 0.08999 |

All 38 changes were among the 114 final-roll stops (+0.04776 BP per such stop). The 11 stops with one reroll and 3 with two rerolls left all chose the exact best category conditional on stopping. This gives no evidence about whether stopping was optimal. Largest gains: seeds 4258781003 (+0.60605, Straight scratch to Choice), 4258781012 (+0.49868, Straight scratch to Choice) and 4258781089 (+0.34118, Balut scratch to Choice).

Exploratory frozen scorer: 46 changes, 24 better and 22 worse than v1; −0.03064 BP/start [−0.07396,+0.01268]. No evidence to adopt that heuristic at eight turns. The all-category exact scorer weakly dominates by construction at any fully solved fixed stop; the measured magnitude and frequency depend on the v1 prefix distribution.

Exact-first extension: at a fixed stop return the exact category when all successors have been solved, or when a candidate's certified lower bound dominates every rival's upper bound. Test the latter at nine turns on fresh stops, reporting certification coverage, unresolved gaps and fallback behavior on every start. For deeper midgame work, these solved contrasts can provide labels, with any approximate chooser tested separately on fresh paired games. Exact recommendations take precedence.

All four first-root cold checks passed and a complete replay reproduced the result file byte for byte.
