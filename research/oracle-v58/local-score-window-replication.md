# Independent replication of positive scoring extensions

Freeze the six arms from [the first transfer test](./local-score-window-transfer.md).
Only the seed block, number of games and solver batching change. Evaluate 8,192
new games starting from seed 922901000. Each arm uses the same streams and
the same exact final-seven solver. Neither the old nor the extended scoring
policy changes when to roll, which dice to hold, or where to scratch. The
first four turns, gap in the middle, and later middle extensions are compared
both individually and together against the previous two-window joint policy.
The overall score is also compared against unmodified v1. This is a fixed
policy evaluation rather than an optimization certificate.

Separately, take the three worst game paths in the *original* sample,
one per extension. Recreate the unique intervention in each, force either
the older scoring action or the alternate and evaluate with 128 new paired
continuations per root. Both arms follow the original joint continuation, so
the estimates address one affected decision, not the distribution of all
downside cases. This conditional audit is separate from the new full-game
average. Selecting historical losses is appropriate for diagnosing them, not
for estimating overall tail frequency.

```sh
# Compile the integer boundary solver as in local-score-aware-hold.md.
ORACLE_WINDOW_REPLICATION=1 node local-score-window-transfer.mjs /tmp/oracle-exact
node local-score-window-losses.mjs /tmp/oracle-exact
```

## Audit of the three preselected downside paths

| Extension | Original single-game BP change | Estimated BP for the same decision on new continuations (approx. 95%) |
|---|---:|---:|
| First four | −7.207 | +0.203 [−0.119, +0.524] |
| Middle gap | −9.240 | +0.158 [−0.009, +0.325] |
| Later middle | −4.425 | +0.110 [−0.105, +0.325] |

All three point estimates reversed sign; all three intervals include zero.
None reproduced the large original trajectory loss, but that does not prove
every override is beneficial. The audit used exactly 768 suffix-boundary
values and six cold parity checks.

## Replication on 8,192 new games

| Window added | Incremental BP/game vs existing joint (approx. 95%) | Changed games | Wins / losses |
|---|---:|---:|---:|
| First four | +0.03350 [+0.01568, +0.05133] | 1,786 | 1,079 / 668 |
| Middle gap | +0.03629 [+0.02018, +0.05240] | 1,923 | 1,155 / 734 |
| Later middle | +0.03234 [+0.02348, +0.04119] | 1,668 | 1,109 / 541 |
| All three | +0.09136 [+0.06721, +0.11552] | 4,330 | 2,684 / 1,584 |

Expanded scoring was +0.19727 [+0.16826, +0.22628] over v1, compared with
+0.10591 [+0.08620, +0.12561] for the existing joint policy. This is smaller
than the first transfer estimate, but positive in every tested window again.
The two disjoint full-game samples together average +0.21354 over v1 and
+0.10035 over the existing joint policy (weighted by sample count, 12,288 games).
The replication evaluated 17,773 boundary states and checked 64 separately
with a cold integer solve. The combined variant changed 5,747 scoring choices.

Carry the expanded policy forward as the strongest scoring research candidate.
No conclusion about improved holds, stopping, scratches, or about individual
choices being provably optimal. The live v1 and draft release branch are unchanged.
