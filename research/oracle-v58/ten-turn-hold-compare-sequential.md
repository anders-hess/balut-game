# Independent sequential hold-comparison test

Retest the opt-in fixed-width hold comparison on 24 fresh ten-turn roots
with one benchmark worker running the reference and candidate processes
sequentially. Rotate their order by seed. The 250,000-state cap, exact
arithmetic and output contract are the same as in the earlier eight-worker
test. No parameters changed based on the new results.

Both builds solved 16 roots and capped eight. All 382 legal-action and
754 scoring-successor numerators matched, and memo counts agreed. Four
additional runs checked fixed versus dynamic comparison at each eligible
comparison and passed the output check as well.

| Wall-time measure | Reference | Fixed comparator |
|---|---:|---:|
| All-request mean | 4.47 s | 4.28 s |
| All-request p95 | 7.32 s | 6.84 s |
| Solved-only median | 3.07 s | 2.92 s |

The ratio of each solved pair had median 1.003× versus 1.052× in the
previous cohort. Aggregate offline timings again favored the fixed
comparison, but the paired typical solved gain did not replicate.
Keep it opt-in and do not claim a robust speedup on normal solved boards.
No live app change.

```sh
bash run_ten_turn_hold_compare.sh --sequential
node ten-turn-hold-compare.mjs --sequential --frozen
```
