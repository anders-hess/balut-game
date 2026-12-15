# Last roll: protect a full-house shot or chase the number row?

Consider three Fours, Fives or Sixes with two distinct singletons, where
the number-row threshold is not reached but still achievable, and the
full-house row is open and unspoiled. Keeping one singleton with the
triple completes a full house with probability 1/6. Keeping just the
triple gives 5/36 full houses but also 10/36 four-of-a-kind outcomes and
1/36 Balut. The tradeoff depends on the whole scorecard, not just the
chance of one type of hand.

For a fresh last-roll board where the frozen incumbent either stops or
chooses one of these holds, compare that action with the other legal
candidates: score now, keep the triple, or keep the triple and either
singleton. This is a local four-action comparison, not every possible
hold/score. The scoring after a last throw and the later policy are held
fixed to the combined score model with the late bridges and the exact
seven-turn terminal value. Enumerate ordered last-roll outcomes with
integer weights totalling 36; coalesce equal literal post-score cards before
evaluating the continuation. This removes final-roll sampling error. The
multi-turn value before the exact tail still uses paired future samples.

Take the first qualifying root per fresh game, six opening and six midgame.
Enumerate every candidate on 12 common fit continuations. Compare the
leading rival against the incumbent on 32 different paired continuations
even if its fit advantage is small. A nominee must clear +0.04 BP at
selection and a stricter lower bound (estimate minus 3.1 standard errors)
must exceed +0.04 on control. This exploratory screen does not certify
statistical optimality or establish a whole-game improvement.

```sh
node research/oracle-v58/local-triple-house-last-roll.mjs /path/to/integer-batch
```

## Results

The selector inspected 13 games to find 12 fresh roots. The reference
recommended keeping the triple alone in every sampled position; this
sample therefore does not measure the effect on positions where it
already stops or keeps four. Each phase had 18 alternative comparisons.
There were 5,022 canonical endpoint queries across batches and 54 matching
cold controls.

| Phase | Roots | Nominees above +0.04 BP | Positive in control | Passed filter |
|---|---:|---:|---:|---:|
| Opening | 6 | 0 | 0 | 0 |
| Midgame | 6 | 1 | 0 | 0 |

The only nomination was keeping 5-5-5-6 rather than 5-5-5 with 17
turns left (dice 5-5-6-1-5). The estimate was +0.06188 BP in selection,
then −0.05380 on control (nominal 95% interval [−0.11795, +0.01034]).
The nominal incremental average counting non-nominations as zero was
−0.00897 BP per sampled midgame position, and zero in opening. One
non-nominated control estimate, keeping 5-6-6-6 rather than 6-6-6,
was +0.00051, which does not establish a useful switch. A different
non-nominated stop (Fours 12 instead of rerolling two alongside 4-4-4,
seed 927101002) scored −0.61204 BP on the control sample.

No switch was admitted, so there is no justified candidate for a whole-game
contest and no policy change. Naturally selected triple-only roots cannot
settle the reverse question. A future asymmetric test would sample the
rarer incumbent already holding four, if enough such roots can be found.
