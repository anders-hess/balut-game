# Opening and midgame positive scoring overrides: exact seven-turn factorial pilot

Fixed before measurement: all 64 paired seeds 3940000000–3940000063 in four
arms, with no early stopping, exclusions or horizon changes. This is a
budget-limited pilot targeting the interaction, not a powered replication.
Each row is one game across all four arms. Scoring overrides act only after
v1 has stopped on that trajectory. Holds, stop decisions, scratches and all
other real-game decisions before the seven-turn boundary come from v1.

Opening (22–24 left): use the frozen afterstate model and 0.10 threshold
from 574e99dcf334b4d90dc7758e524b7e44435b5ff7. Choose its unrestricted
top candidate, then accept only positive-to-positive switches. Do not seek
a runner-up when the top alternative is a scratch. Scorer, features and
checkpoint were compared to that commit. Midgame (15–18 left): reuse the
pooled scorer from 1cb38f5e120f7473eec7e9783a797053b8a6fa89. Use all
positive candidates, 16 paired scenarios, a 0.25 BP margin and its original
strong continuation (optimal scoring at v1's five-turn stop, exact four-turn
tail). Reuse recommendations across arms only for identical decision states
and the same scenario block within a seed. No tuning.

All arms receive the same indexed real dice. For game offset i and t turns
remaining the policy's internal seeds start at 4020000000+64i+16(18-t);
they are disjoint from the actual dice. Exactly at seven turns remaining,
deduplicate matching cards within game and solve all remaining arms in a
shared native batch. Require exact integer responses, denominator 7776^21,
100000 states per card and the solver's 120-second batch time limit. A
failure aborts the shard and prevents reporting a complete result. First
game also compares cold and shared integer values. Exact optimal play takes
priority in the evaluation tail; it does not enter the frozen midgame
model's internal four-turn calculation.

Compute paired contrasts from integer numerators before converting to BP.
Interaction = (both - opening) - (middle - v1). Positive values indicate
superadditivity on this endpoint. Nominal 95% intervals use standard errors
across the 64 game streams, without multiplicity adjustment. Better/worse
counts compare conditional expected final BP for paired prefixes; these
are not realized scores.

Reproduce in this directory (Node 24, GNU g++ 14):
```bash
bash run_combined_seven.sh > /tmp/seven.json
gzip -dc combined-seven-results.json.gz | cmp - /tmp/seven.json
```
For a partial replay pass zero-based half-open indices, e.g.
`bash run_combined_seven.sh 0 1`. The primary merge requires all 64 seeds
exactly once. No four-turn evaluation rows are included.

## Findings

All 256 arm endpoints resolved at seven turns (105 distinct cards counted
within games). Independent replay of game zero matched all four numerators
and switch traces. The refactored pooled entrypoint also reproduced the
archived four-turn replication's worst row, seed 3930000960, exactly.

| Paired contrast | Mean BP | Nominal 95% interval | Better / worse / tied | Worst |
|---|---:|---:|---:|---:|
| Opening minus v1 | +0.0110 | [-0.0988,+0.1207] | 3 / 7 / 54 | -1.1789 |
| Midgame minus v1 | -0.0145 | [-0.1475,+0.1185] | 16 / 13 / 35 | -1.6902 |
| Both minus v1 | +0.0597 | [-0.1455,+0.2650] | 18 / 18 / 28 | -1.5640 |
| Both minus opening | +0.0487 | [-0.0836,+0.1811] | 17 / 11 / 36 | -1.5640 |
| Interaction | +0.0633 | [-0.0265,+0.1530] | 4 / 1 / 59 | -0.9628 |

Opening alone switched 10 times in 10 games, midgame alone 33 times in
29 games. Both together switched 10 times in opening and 32 times in
midgame across 36 changed games. The worst combined game was 3940000002.
Only five games had a nonzero interaction. The pilot establishes neither
a combined gain nor a reliable interaction. Comparison to earlier larger
four-turn audits confounds fresh seeds, sample size and endpoint horizon.
