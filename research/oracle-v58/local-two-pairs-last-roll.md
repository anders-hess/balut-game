# Last roll with two pairs: full house versus number-row flexibility

When only one roll remains and the dice show two distinct pairs, keeping
both pairs gives a 2/6 chance to roll a full house and no chance of four
or five of a kind. Keeping a single pair and rolling three reduces the
full-house chance to 20/216, but adds 15/216 for four of that face and
1/216 for Balut. These probabilities are exact; they do not determine
which action has the better expected final Big Points.

Use roots with a live Full House achievement and an eligible number pair
(Fours, Fives or Sixes with an open, attainable and not-yet-made target).
The incumbent must already stop, hold both pairs, or hold one eligible
pair. Compare those actions only, preserving the incumbent's exact stop
choice if applicable and sharing the frozen combined model for eventual
field selection and play. Enumerate ordered last-roll outcomes with
integer weights out of 216, coalescing equivalent post-score cards;
future paths use a common exact seven-turn terminal value. The earlier
multi-turn value is estimated, not solved exactly.

Recruit up to three distinct roots in each cohort: opening/midgame
crossed with the incumbent holding both pairs or doing something else.
Take at most one eligible root per game, and stop scanning after 384 fresh
games if a cell is unfilled. These are deliberately quota-sampled roots,
not an estimate of occurrence rates. Test the best rival from 12 fit
paths on 32 disjoint control paths. A switch is admitted only if both
the fit gain and the conservative control lower bound (estimate minus
3.1 standard errors) exceed +0.04 BP; no alternative is retuned on
control. An individual board result would still not demonstrate a
generalizable rule or support replacing the live model.

```sh
node research/oracle-v58/local-two-pairs-last-roll.mjs /path/to/integer-batch
```

## Results

All four quotas filled in 15 fresh games (12 distinct test boards).
There were 9,300 canonical endpoint queries across batches and 76
matching cold controls.

| Phase | Incumbent | Roots | Nominated | Positive in control | Admitted |
|---|---|---:|---:|---:|---:|
| Opening | One pair or stop | 3 | 1 | 1 | 0 |
| Opening | Both pairs | 3 | 2 | 2 | 0 |
| Midgame | One pair or stop | 3 | 1 | 1 | 0 |
| Midgame | Both pairs | 3 | 1 | 1 | 0 |

All five nominees stayed directionally positive, but the per-board
intervals crossed zero. Including zero for every non-nomination,
the descriptive gain was +0.03272 BP per opening root and +0.03982
per midgame root. Pooled: +0.03627 [0.00252, 0.07002], a nominal
normal interval for these quota-sampled roots only. This small panel
used a selection procedure that would be expensive in live play.
The aggregate is a signal for more work, not a population test or
confirmation of any single rule.

The largest nominated change was 4-4 → 6-6 with 18 turns left
(seed 927401001): +0.15624 [−0.13477, +0.44725]. Stopping for
Choice 25 rather than holding 4-4 at 25 turns left, an exploratory
contrast only, was +0.14935 [−0.28002, +0.57871]. Three nominees
dropped one of two pairs, but applying this universally would be
unsafe: at 17 turns, 5-5-6-6 → 6-6 was not nominated and measured
−0.31476 [−0.61894, −0.01059]. Stopping for Fours 4 instead of
holding 5-5 was also not nominated and measured −0.66599 on control.

No adoption or whole-game policy test: there is no frozen transferable
rule, all individual candidates failed the gate, and Choice 25 is not
approved. A useful next test would pre-specify a scorecard condition for
dropping the lower pair, or replicate all five board-level estimates on
new control streams before building such a rule.
