# Did the first early category switch cause the extreme outcomes?

Base ab90597d39bc3956e7465531c8485594b390c4e4. From the 128-game replication, keep games where the combined model made any positive-to-positive score switch in the earlier two windows (22–24 or 15–18 turns left). Order by exact common-tail expected final BP for combined minus 10/9/8-only policy, breaking ties by seed. The predeclared six diagnostic cases are the bottom two, the two central ranks (lower middle plus its next rank), and top two. Selection depends on past combined outcomes, so it cannot estimate frequency or mean effect in the game population.

At the first such switch, the candidate and the 10/9/8-only comparator are still on the same board. Reconstruct the v1 prefix and independently reproduce the switch using the same frozen scorer and policy scenario seed. Force only that single category difference. From the scored successors, both arms use unmodified v1 through eight turns remaining and exact optimal play for the final seven. No further category overrides, including the 10/9/8 window. Use the original innovations once as a diagnostic and 24 independently seeded paired continuations per root as the primary measurement (4237851000 + 32i through +23 for case i). These are separate from played seeds and the frozen model's internal forecasts.

The archived contrast includes all later endogenous policy and window differences; the forced comparison does not, so their difference is **not** a causal estimate of an individual later switch. Endpoint values are exact integer expected final Big Points over the seven-turn continuation for each observed prefix; within-root t intervals describe sampling variation of the earlier roll streams. Intervals are not multiplicity-adjusted. Root-level effects concern the common continuation used here, not optimal play all the way from the root. All sampled alternatives must solve exactly at the boundary, with independent cold comparisons on each original-stream pair.

```sh
bash research/oracle-v58/run_integrated_category_audit.sh > /tmp/category-audit.jsonl
cmp /tmp/category-audit.jsonl research/oracle-v58/integrated-category-audit-results.jsonl
python3 research/oracle-v58/integrated-category-audit-summary.py /tmp/category-audit.jsonl
```

## Results (six diagnostic roots, 144 new paired continuations)

| Seed | Selected group | Turns left | First switch | Archived combined minus window | Forced one change, old rolls | Forced one change, fresh mean [95%] |
|---|---|---:|---|---:|---:|---:|
| 4258841027 | Worst | 15 | Fives 10 → Choice 21 | −3.215 | −3.215 | −0.346 [−1.057, +0.366] |
| 4258841003 | Worst | 15 | Fives 5 → Fours 4 | −2.272 | −1.314 | −0.486 [−1.266, +0.295] |
| 4258841070 | Center | 16 | Fours 8 → Sixes 6 | +0.019 | +0.019 | −0.143 [−0.523, +0.236] |
| 4258841086 | Center | 15 | Sixes 12 → Choice 24 | +0.039 | +0.039 | +0.577 [+0.197, +0.956] |
| 4258841015 | Best | 18 | Sixes 24 → Choice 26 | +2.974 | +2.801 | −0.212 [−0.706, +0.282] |
| 4258841082 | Best | 24 | Sixes 12 → Choice 23 | +3.102 | +2.912 | +0.190 [−0.497, +0.876] |

Both worst paths had negative fresh point estimates, but neither establishes a harmful decision. One originally best case turned negative in point estimate; neither extreme positive archived gain persisted at that magnitude. One near-median case, Sixes 12 → Choice 24, showed nominally positive evidence with 18 better and six worse continuations. Do not rank categories or blacklist choices by these selected examples. All 144 pairs plus the six original-stream pairs solved the seven-turn values exactly. Cold checks passed and a full independent replay matched all six lines byte for byte.

## Different next approach

Screen with the frozen policy but estimate only **one** picked challenger versus v1 on an independent panel, targeting the actual planned seven-turn continuation. Do not re-pick an alternative using that same validation panel. Compare at a matched budget to the current pooled max-over-candidates scheme on new, unselected roots. Freeze any short-list, margin and confirmation rule upstream of a fresh whole-game test, and measure abstentions, loss magnitude and mean Big Points as well as local agreement. This separates winner selection from validation and changes the continuation target, rather than memorizing the six diagnostics or just running the old search faster.
