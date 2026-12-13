# Choice versus a flexible number row at simultaneous nominations

The combined research policy gives Choice priority if both scoring models
nominate different positive alternatives at the same V1 stop. Their internal
scores are not on a common scale. This screen compares both proposals
directly against each other and against the original V1 score.

Starting from frozen joint-policy prefixes, take the first twelve actual
dual-nomination stops in each window on separate, disjoint seed streams.
Each game contributes at most one stop to this panel. At the stop, force
one of the three scores, then replay unchanged V1 to the same exact
seven-turn boundary. The 96 paired suffixes per root are fresh and non-
overlapping across roots. The score differences are exact for the final
seven turns conditional on each prefix, but earlier expectations are
estimates under the fixed continuation.

```sh
bash research/oracle-v58/run_local_score_conflicts.sh > /tmp/score-conflicts.json
```

| Panel | Roots | Choice − V1 | Number − V1 | Number − Choice | Number above Choice (estimated roots) |
|---|---:|---:|---:|---:|---:|
| Opening | 12 | +0.5794 [+0.4585, +0.7002] | +0.2950 [+0.2221, +0.3680] | -0.2843 [-0.3540, -0.2147] | 0 |
| Midgame | 12 | +0.4892 [+0.3508, +0.6277] | +0.2333 [+0.1376, +0.3291] | -0.2559 [-0.3344, -0.1774] | 2 |
| Balanced | 24 | +0.5343 [+0.4426, +0.6260] | +0.2642 [+0.2040, +0.3244] | -0.2701 [-0.3218, -0.2185] | 2 |

Opening scan: 1876 seeds before the twelfth root.
Midgame scan: 869 seeds before the twelfth root. These
fixed-hit scan lengths are descriptive, not unbiased frequency estimates.
The balanced row weights the two phase panels equally, not by their
natural incidence. Intervals are nominal 95% normal intervals across
independent roots rather than across the 96 nested suffixes. There
were 6912 exact boundary queries and
72 cold cross-checks, with no tail fallback. Root-level
contrasts and both 48-path halves are in the results file.

Opening range, number minus Choice: -0.4566 to -0.0253.

Midgame range, number minus Choice: -0.4551 to +0.0157.

Keep Choice-first on this conflict surface. Both proposals improve on
V1 on average in the sampled dual-nomination positions, but Choice
leads by about 0.27 expected Big Points per such decision. Number's
two positive head-to-head estimates are both under 0.016 and neither
resolves positive. This is not a new whole-game gain; it is support for
the existing arbitration under the fixed follow-up. No ranking is
changed, and no live or draft PR edits were made.
