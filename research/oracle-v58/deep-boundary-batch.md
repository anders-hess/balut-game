# Reusing exact turn-start calculations at 8–10 turns

The research batch adapter now has a separate opt-in build for
eight through ten turns. It uses the existing wide-integer
Bellman solver and keeps the same solver objective. The normal
build still only accepts exact four- and seven-turn batch
requests. The research build can retain up to 500,000 memoized
states across queries with an explicit per-query cap. Resource
misses return no recommendation and clear the incomplete memo.

The paired test compares the same compiled research binary and
same input order with either cold or shared memo. Each horizon
has 12 independently traced V1 boards and three groups of
nearby boards from differing scores and sampled continuations.
The experiment budgets 100,000 new states per board in both
modes; a shared result can therefore complete at the same
budget when earlier boards have already computed some states.
The scheduling of cold/shared processes is alternated.

Every matched result checks the exact turn-start numerator,
denominator, and every root action numerator. The direct
single-position checks include every shared-only solution,
plus the first and last commonly solved boards in each group.
Cap-failure recovery is separately exercised.

## Results (100,000 new states per board)

| Turns left | Independent cold / shared | Nearby cold / shared |
|---|---:|---:|
| 8 | 12/12 / 12/12 | 22/22 / 22/22 |
| 9 | 9/12 / 9/12 | 22/25 / 23/25 |
| 10 | 2/12 / 2/12 | 22/32 / 24/32 |

Overall 89/115 solved cold, 92/115 shared. All 3,121
common action numerators were identical. The direct cross-check
covered 15 boards, and all six cap-recovery checks passed.
Among commonly solved boards, resource sharing reduced new
states from 3,765,841 to 2,305,890 (38.8% fewer). Summed
batch times were 163.6 s versus 128.7 s including caps
(1.27×). For the 22 nearby eight-turn boards, runtime dropped
from 11.0 s to 4.4 s. A rerun returned the same counts, with
nearby eight-turn times of 11.5 s versus 4.7 s. These are batch
research workloads, not individual phone latencies.

The standard build still solves a seven-turn smoke test and
correctly rejects the eight-turn request. The eight-turn batch
is promising on this sample, not a practical guarantee for
every eight-turn position. Do not silently substitute estimated
values for state-capped nine- or ten-turn boards. A useful next
test is report quality/runtime with seven versus eight exact
ending turns on matched deeper fixtures and a visible fallback.

```sh
bash research/oracle-v58/run_deep_boundary_batch.sh
node research/oracle-v58/deep-boundary-batch.mjs --frozen
```
