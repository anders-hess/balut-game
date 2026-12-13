# Confirm the frozen, narrow Choice scorer on wholly new games

Repeat the positive [first test](local-choice-quota-games.md) using the
same control fit, the same cutoff (+0.10 BP), no quota features, and no
refitting. Four arms share the same 4,096 new dice streams
(919301000–919305095), V1 outside the eligible windows, and exact
integration of their last seven turns:

1. V1 everywhere until the fixed tail.
2. V1 plus the frozen gate with 22–24 turns left.
3. V1 plus the frozen gate with 15–18 turns left.
4. V1 plus both frozen gates.

Each gate only changes the scoring category when V1 already decided
to score and picked either positive Choice or the highest-valued
positive Fives/Sixes option. The selected score is not an exact optimal
answer; the paired result estimates the final Big Point effect of the
tested early policy. The final-seven values and signed differences
on each prefix are exact, with no numerical fallback. All games,
including games with no switches, count in the paired comparisons.
The combined-minus-single contrasts and interaction use the same
streams, not sums of independently estimated policies.

```sh
bash research/oracle-v58/run_local_choice_replication.sh
```

| Arm vs V1 | Games changed | Better / worse endpoints | Δ expected final BP/game | Nominal 95% paired interval |
|---|---:|---:|---:|---:|
| Opening only | 684 (16.7%) | 488 / 193 | +0.05164 | +0.03485 to +0.06842 |
| Midgame only | 988 (24.1%) | 708 / 277 | +0.05385 | +0.03676 to +0.07094 |
| Both | 1,517 (37.0%) | 1,076 / 436 | +0.09822 | +0.07505 to +0.12140 |

3,315 exact endpoint keys across workers. Enabling both still beats
each isolated window: +0.04659 over opening alone and +0.04438 over
midgame alone, both intervals above zero. Interaction −0.00726
(−0.01524 to +0.00072) is not reliably different from zero.
All 716 opening switches and 1,092 midgame switches in the combined
arm moved *into* Choice. This is not a two-way improvement and
does not validate the previous Choice 25 rule, any different turn range,
or any hold, stop or scratch modifications.

The largest negative prefix was Fives 15 to Choice 25 with 17 left
(−5.23; seed 919302151). Opening's worst was Sixes 12 to Choice 24
with 23 left (−4.99; seed 919303364). These exact endpoint differences
are realized after following particular prefix rolls, not the
conditional expected losses of those original decisions. No claim
that individual games never get worse.

This reproduces the category-policy gain on a second disjoint natural
cohort and supports retaining the component as a research candidate.
Before deployment, test severe loss roots with independent
counterfactual continuations and ensure the final combined player
policy still wins after other decision changes. No app, draft PR
or production is changed.
