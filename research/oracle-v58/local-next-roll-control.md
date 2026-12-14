# Next-start control variate for paired action gaps

The first dice roll of the **next** turn is shared between the stop/hold
alternatives in a paired continuation. On each resulting scorecard, form
the v1 within-turn opening value on all 252 sorted five-dice rolls. Center
that lookup by its exact probability-weighted mean (enumeration, ordinary
floating-point arithmetic). For a last-roll action, combine the centered
lookups with the exact current-roll branch weights and take the difference
to the v1 action's lookup. The resulting control has mean zero under a
fair next roll, even when the two action arms leave different scorecards.

For each comparison separately, regress the paired exact-tail label on
this control using 32 training suffixes. Freeze that coefficient before
subtracting beta times the centered control on the 64 unseen suffixes.
The raw and adjusted means target the **same fixed continuation policy**,
not the full-game optimum; the potential gain is lower sampling error,
not more Big Points from playing the control. This is intentionally a test
of measurement only, with no change to nomination, confirmation, or v1.

Reproduce with the same exact-integer batch helper as
`local-stop-hold-independent-screen.md`:

```sh
node research/oracle-v58/local-next-roll-control-checks.mjs
ORACLE_NEXT_ROLL_CONTROL=1 node research/oracle-v58/local-stop-hold-independent-screen.mjs /path/to/exact-boundary-batch > next-roll-control.json
```

Fresh root/suffix bases 924701000 / 924801000. The enriched panel selects
tight last-roll decisions, with 8 roots per phase and v1 stop/hold stratum.
Multiple alternatives on one root share data; pooled variance ratio is
descriptive (sums of squared standard errors, all with the same sample size),
and the interval summarizes root-averaged deltas.

## Result

28,184 distinct-within-root seven-turn boundary evaluations; the first two
per root (64 total) matched cold computations exactly. Weighted first-roll
values matched the direct v1 guide at all 252 outcomes on four check boards.

| Phase | Roots | Comparisons | Lower variance | Change in summed variance |
|---|---:|---:|---:|---:|
| Opening | 16 | 30 | 12 | +3.25% |
| Midgame | 16 | 32 | 7 | +6.78% |
| Combined | 32 | 62 | 19 | +4.32% |

On the enriched panel the root-averaged squared-SE increase was 0.000579
(approximate 95% interval [0.000073, 0.001086]); each phase on its own
straddles zero. Do not adopt this control fitted separately on 32 paths.
The next starting roll might be informative only on some boards, but
that is not established by this fit. No scoring or reroll policy changed.
