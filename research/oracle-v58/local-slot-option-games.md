# The option to wait for a better number-category roll

The previous repair model committed exactly one turn to every empty
slot. Here a small exact row problem lets you reject a completed roll
and try again on a later opportunity. For a row with k slots before
the decision, give it k+2 opportunities in both action afterstates.
This is a fixed stylized budget, not the real value of two additional
turns, and opportunities for different rows can overlap in real play.

With remaining target g in matching dice, slots k and opportunities h,
a roll yielding n matches can be accepted or skipped. The numerator
recurrence is

    A(h,k,g) = Σ_n weight(n) * max(A(h−1,k−1,max(0,g−n)), A(h−1,k,g))

where weights are the five-die binomial numerators with per-die three-roll
success 91/216. The denominator is (216^5)^h. A made target has
probability 1 and a target beyond all remaining capacity has probability 0.
The recurrence agrees with the dedicated binomial model for h=k and
with the probability of at least one five-of-five roll in two attempts.
It is exact for this one-row model only; the true game involves competition
with other rows and information from dice held for other categories.

Use the difference between the two action afterstate valuations,
plus the same V1 small-point bonus differential for all arms. The
alternative must be a positive Fours, Fives or Sixes score at a V1
stop, within 0.15 V1 Big Points of its recommendation, and must score
over 0.10 higher on the candidate model. No scratch, reroll or stop
change. The dedicated control is identical but uses one fixed turn per
slot. Compare both against V1 on the **same 2,048 new seeds**, with
the same exact final seven turns in all arms. Report both phase-solo
and combined changes, plus direct paired flexible-minus-dedicated
differences. Criteria frozen before those seeds.

```sh
bash research/oracle-v58/run_local_slot_option_games.sh > /tmp/slot-dedicated.json
bash research/oracle-v58/run_local_slot_option_games.sh flexible > /tmp/slot-flexible.json
node research/oracle-v58/compare_local_slot_option.mjs /tmp/slot-dedicated.json /tmp/slot-flexible.json
```

## First 2,048 paired games

| Phase | Dedicated vs V1 | Flexible vs V1 (nominal 95% interval) | Flexible changed games |
|---|---:|---:|---:|
| Opening | +0.00254 | +0.00433 [−0.00983, +0.01848] | 83 |
| Midgame | −0.00229 | +0.01716 [−0.00098, +0.03530] | 155 |
| Combined | +0.00026 | +0.02250 [−0.00043, +0.04544] | 237 |

Combined flexible policy changed 268 decisions, with 109 positive and
119 negative paired game values, and 9 changed games with tied values.
Worst sample difference was −4.968 BP from a midgame Fours 4 → Sixes 6
switch; one sampled future is not evidence that the underlying
scorecard choice was harmful by that amount. Opening/mid game counts are
from separate policy arms, not subsets of the combined arm.
There were 74 exact endpoint evaluations for the dedicated policy's
paired sample and 463 for the flexible sample.

## Independent replication

Freeze both policies and evaluate both on a disjoint 4,096-game block.

```sh
bash research/oracle-v58/run_local_slot_option_games.sh dedicated replication > /tmp/slot-repl-dedicated.json
bash research/oracle-v58/run_local_slot_option_games.sh flexible replication > /tmp/slot-repl-flexible.json
node research/oracle-v58/compare_local_slot_option.mjs /tmp/slot-repl-dedicated.json /tmp/slot-repl-flexible.json
```

| Phase | Dedicated vs V1 | Flexible vs V1 (nominal 95% interval) | Flexible minus dedicated (nominal 95% interval) |
|---|---:|---:|---:|
| Opening | +0.00510 | +0.01997 [+0.00575, +0.03419] | +0.01487 [+0.00167, +0.02807] |
| Midgame | +0.00701 | +0.02516 [+0.01217, +0.03814] | +0.01814 [+0.00646, +0.02983] |
| Combined | +0.01211 | +0.04840 [+0.02933, +0.06747] | +0.03629 [+0.01881, +0.05377] |

The independent flexible policy changed 184 opening-only games and
306 midgame-only games. In combination it changed 517 decisions
across 473 games (11.5% of all games), with 257 positive and 190
negative paired values and 26 changed games tied. Worst sample
difference was −7.452 BP on Fours 8 → Sixes 6 with 16 turns left.
This is the outcome after a sampled continuation prefix, not an
action regret estimate. 138 and 924 exact boundary evaluations in
the dedicated and flexible comparisons respectively.

Keep the flexible rule as a research candidate: the independent
block supports a gain over both V1 and the dedicated control in
each tested window. It does not prove a global optimum, superiority
on every position, or any gain outside the tested scoring choices.
Next, re-evaluate the largest negative samples with many disjoint
suffixes and test interaction with the separate validated Choice
candidate before proposing integration. Do not add the two reported
effects: changed number-row occupancy may affect Choice's later
recommendations. No app, deployment or draft PR edits.
