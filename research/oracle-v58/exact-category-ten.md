# Exact-first category choice at a fixed stop with ten turns left

Base 6eedc88b8db999913fab54755cf13c9b86fb34c0. Fixed seeds 4258801000–4258801063 inclusive, sharded 16/16/16/16. One stop per game, reached using v1 on all holds, stops and earlier category choices. No selection by type, prospects or compute cost. At the observed stop, check the normal v1 entrypoint and consider all open categories, including scratches. This isolates category choice; it does not optimize the current stop or hold.

Compute each legal scored successor using the existing deep before-roll integer solver for nine optimal future turns, denominator 7776^27. Use an independent 250,000-state and 180-second cap per successor, so a failed alternative does not erase the other values. Solved alternatives have equal lower and upper values. Otherwise, monotone rewards imply valid coarse bounds: already banked Big Points and the terminal Big Points obtained by filling all empty cells with independent category maxima. No approximate evaluator contributes a bound. Cold-check all solved successors at the first stop of each shard.

A category is proven best only when its lower value reaches all rivals' upper values. Keep v1 when it is a certified top or when no certified candidate is strictly better. For an override, the difference is bounded by the candidate lower minus v1 upper and candidate upper minus v1 lower. Fallback contributes zero to measured policy gain, not zero potential regret. The fixture explicitly separates exact paired comparisons that beat v1 from proof of the best category. All conclusions apply to the observed stop, not the full game trajectory or phone response time.

```sh
bash research/oracle-v58/run_exact_category_ten.sh > /tmp/category-ten.jsonl
cmp /tmp/category-ten.jsonl research/oracle-v58/exact-category-ten-results.jsonl
python3 research/oracle-v58/exact-category-ten-summary.py /tmp/category-ten.jsonl
```

## Results

All 64 planned seeds reached a v1 stop. 306 of 309 legal successors were solved exactly; three hit the state cap, on the same board. There were 63 all-action exact stops, zero partially certified tops and one bounded-only stop where the policy retained v1. The unresolved stop had no known exact improvement over v1 among the available numeric pairs.

The policy strictly improved 14 starts and matched v1 on the other 50 (including the fallback). Mean observed fallback-policy gain **+0.034627 final BP per start**; nominal paired 95% t interval **[+0.008354, +0.060899]**. The cohort's arithmetic gain interval collapses to [+0.034627, +0.034627] because every changed action had exact pair values. The uncertainty across seeds is separate. Exact-only results in 63 starts were +0.035176 [ +0.008498, +0.061854 ]; the 63 solved starts are not a population-wide coverage guarantee.

| Strict change | Count | Total BP gain across starts |
|---|---:|---:|
| Positive → positive | 6 | +1.40333 |
| Positive → scratch | 3 | +0.53378 |
| Scratch → positive | 2 | +0.27103 |
| Scratch → scratch | 3 | +0.00796 |

All 14 changes came at the 55 final-roll stops. At nine earlier stops, v1's category was not changed; this says nothing about whether continuing the roll would have helped. The largest gain was +0.60852 expected final BP for scoring Choice instead of Sixes with 6,2,6,6,4 (seed 4258801041). No root had multiple certified tops.

First-stop cold checks passed in each shard, and an independent compilation and first-stop run of each shard reproduced all four corresponding result lines byte for byte.

## Next policy test

Do not add the independent 8/9/10 gains. The next paired experiment should follow each resulting scorecard after every category change, measure arms v1 and the exact-first scorer in turns 10/9/8 on identical dice innovations, and give both arms the same optimal final seven turns. Prefer a nested 10-only versus full window contrast on fixed new streams. Applying a scorer calibrated to optimal continuation at only some future stops can change its realized policy gain, so the benchmark must compare actual trajectories, not independently add local labels.
