# A fixed-budget safety screen for predicted score improvements

With the decision to stop fixed, compare every positive legal score
against the expanded field policy. Use common dice continuations and
exact final seven turns. In each of three fixed budgets (8, 16, 32 paired
paths), compute a lower estimate of the gap using one-sided Student-t
intervals at Bonferroni .05/6 within each board. Switch only if the
highest lower estimate exceeds +.02 expected Big Points. Treat
zero observed variance as uninformative; small samples miss rare losses.
Compare separately to an ungated sample-best rule at the same budget.

These are deliberately approximate intervals. Skewed small samples can
violate the t approximation. The three budgets are descriptive, not a
license to stop at the first positive result of sequential peeking.
A fail to admit means no change, not proof that the baseline is optimal.

Independent holdout: 64 disjoint continuations, comparing the signed
difference to the unchanged expanded policy. There are 32 fresh roots,
balanced across opening/midgame and v1/expanded score agreement versus
disagreement. This is enriched, not representative of game frequency,
so the main estimate is a root average, not a full-game gain. Evaluate
different budgets without choosing a winner on the holdout panel.

```sh
node research/oracle-v58/local-score-gap-gate-checks.mjs
ORACLE_SCORE_GAP_GATE=1 node research/oracle-v58/local-score-option-impact.mjs /path/to/exact-boundary-batch > local-score-gap-gate-results.json
```

Root base 925101000, suffix base 925201000; use the same exact integer
batch build as the score option impact protocol.

## Held-out result

32 roots, 61 positive contrasts, 8,928 exact-tail endpoints and 64
matching cold checks. No gated scoring change in the opening. The midgame
gated choices changed 0/1/0 at 8/16/32 paths. The lone 16-path choice
measured +0.1611 BP but did not clear its independent check interval;
it was no longer admitted at 32 paths. The ungated budgets switched
9/6/4 roots, respectively, including 4/2/1 with negative point estimates.
Across all roots ungated estimates were -0.0127/-0.0059/+0.0070 BP/root,
all interval estimates overlapping zero. The guard blocks noisy switches
but was not an upgrade to the expanded scoring recommendation. Do not
adopt a different policy or promote from this panel; no full-game run.
