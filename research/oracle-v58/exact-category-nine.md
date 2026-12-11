# Exact-first category choice at the actual nine-turn v1 stop

Base 02eea4d5f8fb9c1e3afbaa95a92afff4334b38ad. Fixed seeds 4258791000–4258791095 inclusive before measurement, four contiguous shards of 24. One actual v1 stop per game, including scratches and early stops. The prefix uses v1 for every hold, stop and earlier score; the actual stop category is independently compared to the regular recommendation entrypoint. All open categories are considered. Apply the game's score and legal column placement and assert that eight slots remain after scoring.

Use the existing extendedBoundaryBatchValues deep integer before-roll solver, one successor per request with a separate 250,000-state cap and 180-second timeout per card. This isolates resource limits to a single action and retains other exact values. For the first stop in each shard, rerun all solved cards cold and assert equality of the integer numerators and denominator. The common denominator is 7776^24, integrating the first roll and two optional rerolls for each of eight optimal future turns. The numerator includes accrued and future category and bonus Big Points.

For an incomplete successor, the already banked total BP is a lower bound; filling all empty slots with category maxima bounds the total BP above, since category and total-small bonus rewards are monotone. No heuristic evaluation enters either bound. A category is certified if its lower bound reaches the upper bound of every other category. Keep v1 on exact ties. For incomplete sets switch only when a certified candidate strictly beats the v1 upper bound. For a switch bound the policy gain by candidate lower minus v1 upper and candidate upper minus v1 lower. Keeping v1 gives exactly zero policy gain even if the optimal category is unresolved. All values concern the observed stop only.

Run from the repository root with GNU C++20 and Node; the summary uses Python/SciPy:

```sh
bash research/oracle-v58/run_exact_category_nine.sh > /tmp/category-nine.jsonl
cmp /tmp/category-nine.jsonl research/oracle-v58/exact-category-nine-results.jsonl
python3 research/oracle-v58/exact-category-nine-summary.py /tmp/category-nine.jsonl
```

The per-seed fixture records all legal categories, small-point scores, exact or bounded numerators, resource status, all certified winners, the policy choice and its gain interval.

## Results

All 96 planned starts reached a v1 stop. All 428 legal successor values were exact. Root coverage: 96 fully exact, zero certified on partial values, zero bounded-only and zero missing. There were no resource failures and no tied maxima. 22 roots improved (22.9%); v1 maximized the other 74. The fully exact subset and the all-start fallback policy both averaged +0.027796 BP/start. On this fixed cohort the policy gain bounds coincide at [+0.027796,+0.027796]; the nominal paired 95% t interval across seeds was [+0.013787,+0.041805]. These quantify different uncertainties.

| Strict change | Count | Total BP gain across starts |
|---|---:|---:|
| Positive to positive | 7 | 1.31971 |
| Positive to scratch | 4 | 0.71079 |
| Scratch to positive | 3 | 0.26470 |
| Scratch to scratch | 8 | 0.37323 |

v1 scored positively 64 times and scratched 32 times. All 22 improvements came among 84 final-roll stops. The remaining 12 early stops (9 with one reroll left and 3 with two) already chose the best category conditional on stopping. On seed 4258791088 the best category deliberately scratched Straight rather than taking 10 in Fives, gaining 0.276571 expected final BP. The next two gains, 0.237860 and 0.235706, both came from scoring 24 in Choice rather than 12 in Sixes.

The first roots at offsets 0, 24, 48 and 72 passed cold integer comparisons. A separate one-root run for each offset reproduced those four fixture lines byte for byte. The evidence supports an exact-first scorer at these observed stops; whole-turn optimality, population-wide resource coverage and repeated use earlier in the game remain untested.
