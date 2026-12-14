# Which field to cross out, with the whole scorecard in view

Previous scratch experiments priced a field using a fixed number of isolated
attempts or compared scoring zero to taking a positive score. Here both
actions score the same immediate zero, and the alternative is nominated by
paired continuations of the **whole** scorecard. In particular, remaining
slots, achievements, and the Small Point bonus stay coupled. Stopping and
dice are fixed. Choice is eligible if its actual score is zero, not by
assuming it behaves like a number row.

Fresh roots have at least two legal scratch categories and the frozen model
already chooses a scratch. Take the first qualifying root per generated
game, with eight roots each at 22–28, 17–21 and 12–16 turns remaining.
For each root, compare all legal scratch alternatives on 16 shared future
dice streams, choose the best on that sample, then measure that same
alternative on 64 disjoint paired control streams. For the unmodified
future policy both arms use the frozen combined model before the exact
seven-turn continuation. The experimental exact eight-turn score selector is
not integrated into either arm. A change must clear +0.04 BP in nomination and
on a conservative control lower bound (mean minus 3.3 standard errors).
This is an exploratory normal-based filter, not a simultaneous proof of
true advantage; report control values even below the nomination threshold.

Only the terminal seven-turn values on each stream are mathematically exact.
Earlier values are estimates under the specified frozen continuation, not a
claim that every possible future strategy has been solved. Results concern
an enriched root panel, not the frequency or gains of a changed policy in
whole games. Independent confirmation on one board does not translate into
a transferable rule. No live change follows from this experiment alone.

```sh
node research/oracle-v58/local-scratch-paired-teacher.mjs /path/to/integer-batch
```

## Results

24 qualifying roots from 33 generated games, 83 alternative comparisons,
4,594 canonical boundary queries across batches, 96 matching cold controls.

| Phase | Roots | Nominees above +0.04 BP | Positive in control | Passed filter | Average held-out BP per tested root |
|---|---:|---:|---:|---:|---:|
| Opening | 8 | 1 | 0 | 0 | −0.06218 |
| Early midgame | 8 | 1 | 0 | 0 | −0.00578 |
| Later midgame | 8 | 2 | 1 | 0 | −0.00601 |
| All | 24 | 4 | 1 | 0 | −0.02466 |

Root averages count a non-nomination as zero and use the independent
continuation mean for a nomination, before applying the safety filter.
Pooled across the panel, the descriptive 95% normal interval is
[−0.06702, +0.01771]. There is no full-game contrast: no candidate
qualified for that step, and the admitted policy makes zero changes.

The largest nominated downside in control was crossing out Fives instead
of Balut at 27 turns: +0.741 on 16 selection streams became −0.497
[−1.047, +0.052] on 64 control streams. At 16 turns another candidate
crossing out Sixes instead of Balut went from +0.196 to −0.128
[−0.248, −0.008] (unadjusted descriptive intervals). One late-midgame
alternative was positive (+0.080) but did not clear the control lower bound.

Ordinary short Monte Carlo lookahead is not a sufficiently stable teacher
here. Rather than widening the scratch rule, a distinct next step is to
test whether a jointly computed low-score opportunity feature can remove
variation before ranking actions, with a frozen alternative and a
comparison against the unmodified model on independent games.
