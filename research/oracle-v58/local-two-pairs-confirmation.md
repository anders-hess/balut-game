# Independent deeper confirmation of two-pair decisions

The first two-pair screen found five candidates whose 32-path control
means were positive, but no individually reliable gain. Freeze all five
original nominees (no further selection) and include two earlier adverse
comparisons as downside controls: dropping the lower pair in one board
and scoring Fours 4 instead of chasing a number row in another. Regenerate
and assert the legal action identifiers against the earlier saved boards.

Measure each of the seven comparisons on 128 new paired future
streams, disjoint from both previous panels. Exactly enumerate the
remaining roll with integer multiplicities out of 216, pair future
innovations, share the same frozen combined score policy after the forced
action and the exact seven-turn terminal value. No part of this test
fits a rule. The target for a promising local change is a lower bound
(mean minus 3.1 standard errors) above +0.04 Big Points; a downside
control is directional if the corresponding upper bound is below zero.
These conservative normal intervals are exploratory rather than
finite-sample guarantees. No inference about unselected boards or
whole games follows even if an individual effect clears the gate.

```sh
node research/oracle-v58/local-two-pairs-confirmation.mjs /path/to/integer-batch
```

## Results

128 independent paired continuation streams for each of seven boards,
16,052 canonical queries across worker-local integer-solver chunks,
108 matching cold controls.

| Turns left | Frozen comparison | Previous control | New mean | New nominal 95% interval |
|---:|---|---:|---:|---:|
| 28 | Keep 3-3-6-6 → keep 6-6 | +0.01170 | +0.07037 | [−0.00877, +0.14950] |
| 28 | Keep 4-4-6-6 → keep 6-6 | +0.03525 | −0.09439 | [−0.17281, −0.01596] |
| 25 | Keep 4-4 → score Choice 25 | +0.14935 | +0.19424 | [−0.11364, +0.50211] |
| 20 | Keep 4-4-5-5 → keep 5-5 | +0.08269 | +0.05866 | [−0.01147, +0.12880] |
| 18 | Keep 4-4 → keep 6-6 | +0.15624 | +0.12043 | [+0.03338, +0.20748] |
| 17 | Keep 5-5-6-6 → keep 6-6 (downside control) | −0.31476 | −0.24430 | [−0.35674, −0.13186] |
| 21 | Keep 5-5 → score Fours 4 (downside control) | −0.66599 | −0.19804 | [−0.43709, +0.04101] |

Four of five nominees stayed positive, but none cleared the predeclared
bound; the 18-turn switch from Fours to Sixes has a positive nominal
interval but its stricter lower bound is −0.01725. Choice 25 is not
approved. The 17-turn downside repeated and even cleared its stricter
negative bound (upper −0.06646). In the opening, two similar boards
where the incumbent held both pairs gave opposite point estimates.
A general "drop the lower pair" rule is not supported. The average
among selected nominees (+0.06986, 2/3 positive in opening and 2/2
in midgame) is not a full-game gain or an estimate for new roots.

No adopted change. The next distinct approach should explain the
different directions using scorecard pressure or compare the relative
chase of two number rows, rather than tune a threshold to these seven
boards or continue treating all two-pair shapes as equivalent.
