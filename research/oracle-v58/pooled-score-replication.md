# Independent replication of the frozen positive-midgame scorer

This replication uses the same policy and gate as
[the original 512-pair study](pooled-score-whole-policy.md):
16 paired policy scenarios, a +0.25 BP override margin, positive
category-to-category changes only at v1 stopping points with 15–18
turns left, v1 elsewhere until a shared exact four-turn endpoint.
Both sides see identical actual dice. For policy evaluation the
two actual trajectories are independent of the model scenario streams.
There is no retuning and no change to fallback play. Exact proof of the
best move always takes precedence over the estimated comparison.

The seed blocks were fixed before this run: 1024 paired actual seeds
3930000000–3930001023, and scenario seeds based on 4010000000 with
disjoint 16-scenario blocks by game and turn. The first and second 512
are fixed descriptive checks; only the full independent replication
is the primary test. No result-based stopping. A lower 95% paired
bound above zero is required to call the gain independently replicated;
otherwise park this policy. The outcome is expected final Big Points
from paired observed prefixes followed by the same optimal endpoint,
not a distribution of individually realized final scores. A gain in
this four-turn midgame window would not establish v2's broader goal.

Reproduce with Node 24 and GNU g++ 14:

```bash
ORACLE_POOLED_REPLICATION=1 JOBS=8 bash run_pooled_score_whole_policy.sh \
  | cmp - pooled-score-replication-results.json
```

## Replication result

| Fixed cohort | Pairs | Mean BP gain | Nominal paired 95% interval |
| --- | ---: | ---: | ---: |
| Full replication | 1,024 | +0.09885 | +0.03258 to +0.16512 |
| First half | 512 | +0.11531 | +0.02463 to +0.20598 |
| Second half | 512 | +0.08240 | −0.01434 to +0.17913 |

Expected score was higher in 275 games, lower in 177 and unchanged in
572. The rule changed a category in 462 games, more than once in 65.
The largest observed gap was −6.73606 BP; two Fives-to-Choice overrides
occurred in that game, without establishing the separate causal
contribution of each. The largest gain was +6.81221 BP. Neither extreme
is attributable merely to the immediate marginal model value: both
include changed future play and realized intermediate dice.

The fresh primary interval clears zero with the same positive direction
as the original +0.07181 estimate. This shows an average benefit for the
specified positive category intervention with 15–18 turns left under
this shared endpoint, not a no-regression guarantee, a finding about
rerolls or scratches, or permission to change the live app. Next, measure
interactions with the established opening score rule and the actual
seven-turn exact policy in fresh paired games; investigate losses rather
than hiding them in the mean.

All 32 shards completed. Aggregation checks contiguous coverage, expected
scenario namespace, and all exact-numerator differences. A separately
compiled and independently run eight-game smoke shard reproduced the same
eight trajectories exactly. Results retain a SHA-256 digest of the
complete ordered trajectory records.
