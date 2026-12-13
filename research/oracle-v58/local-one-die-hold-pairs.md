# Which one die should we reroll?

The earlier timing model compared taking a score with a one-die reroll.
Here both arms reroll one die and differ only in which die is released.
At one reroll remaining, if V1 chooses to hold four, hold its favorite
four versus its highest-ranked *different* four, as computed by averaging
V1 stop values on all six faces. Neither stopping nor rerolling two or
more dice is a candidate. Keep one first eligible natural V1 prefix per
seed: 12 opening and 12 midgame positions.

For each suffix, evaluate both holds on all six outcomes with exact
1/6 weights (integer sums); both continuations use the same V1 guide
and frozen Choice scoring gate until the exact seven-turn boundary.
Unknown future play before that boundary is sampled; this is not an
exact solution for an early hold. Evaluate the +0.10 BP discovery screen
on 20 disjoint paths after using 12 paths to nominate a switch. Per-arm
scorecard estimates are paired within paths. Report all roots including
zeros for declines. Cohorts are small and conditional, not a whole-game
impact estimate; any suggested online rule needs independent natural
whole-game testing. No app or PR edits.

```sh
bash research/oracle-v58/run_local_one_die_hold_pairs.sh
```

| Phase | Selected | Forced alternative minus V1, expected final BP/root | Nominal 95% interval |
|---|---:|---:|---:|
| Opening | 0/12 | −0.436 | −0.568 to −0.304 |
| Midgame | 0/12 | −0.420 | −0.578 to −0.262 |

The gated policy made no changes. All 12 opening holdout means and
11/12 midgame means favored V1; the exception was about +0.010 and
not selected. Hence there are no gated losses or verified improvements
to report. One midgame alternative was −1.055 BP on its independent
panel. 3,686 distinct exact endpoints within roots plus 48 cold checks;
duplicate future scorecards within each root were evaluated once.

This tests the strongest V1-ranked *other one-die hold*, not all holds.
The next distinct question is whether changing the **number** of dice
rerolled has value, e.g. one vs. two on the same board. That changes
the probability of preserving a scoring opportunity while trying
for a higher threshold. Keep both scoring and continuation policies
fixed so a hold effect is not attributed to the scorer. No candidate
promoted and no live or draft changes.
