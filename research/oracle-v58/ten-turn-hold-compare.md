# Fixed-width comparisons in the exact hold lattice

The existing hold lattice maximization repeatedly compares wide integer
action values. The active limb count is known for the whole table.
Dispatch once at that level to a lexicographic comparator specialized
for one to four limbs, the widths encountered in the shallower memo
subtrees. Keep the general comparison for higher widths. Compare limbs
from most to least significant, keeping the strict comparison so equal
values do not change the selected representative. The topology, policy,
chance distribution, stop values and integer denominators are unchanged.

Run on fresh ten-turn first rolls. Compare identical caps, alternating
which build runs first in each pair. Require exact equality of every
legal action numerator, successor numerator, and the total memo count.
The checked build also compares each specialized branch against the
dynamic comparator on four audit roots. Timings are offline with eight
workers and are not measurements of app responsiveness.

## Results

Both builds solved 21 of 24 roots and hit the state cap on three. All
558 legal-action and 980 scoring-successor numerators matched, and
memo counts were unchanged. All four comparison-audit roots passed.

The median paired speedup on solved roots was **1.052×**. The aggregate
mean across all requests improved from 3.93 to 3.72 seconds (5.4%); solved
group medians were 3.09 and 3.05 seconds. All-request p95 was 7.64 and
7.52 seconds. This is a modest improvement, not enough to meet an
interactive latency target. An independent sequential run should verify
the difference before folding the variant into the research route.
No app changes.

```sh
bash run_ten_turn_hold_compare.sh
node ten-turn-hold-compare.mjs --frozen
```
