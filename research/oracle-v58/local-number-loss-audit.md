# Recheck large sampled losses from flexible number scoring

A paired full-game loss after a different scoring choice does not directly
estimate the quality of that choice: one different prefix may run into
an unusually good or bad sequence. Recreate the three worst opening and
the two worst midgame single-switch roots in the independent number-row
archive, plus the archived joint-policy single number switch at seed
921403580. Also collect the first eight naturally triggered roots per
phase from a disjoint seed range. These are forward tests of selected
states, not samples of all possible game states.

At each root force the V1 score or the proposed number score, then replay
the same 128 fresh, paired innovation streams with unmodified V1 in both
arms until the common exact final seven turns. Each root has its own
disjoint suffix block. No model is fitted here. Check the first pair in
each root in both shared and cold exact mode. A mean is conditional on
this continuation, not a proof of global action regret. Per-root 95%
intervals are nominal paired normal intervals, not a multiple-testing
correction. Two 64-path halves are diagnostic and reported in the JSON.

```sh
bash research/oracle-v58/run_local_number_loss_audit.sh > /tmp/number-loss.json
```

| Phase | Seed | Turns left | V1 → number | Archived prefix gap | Fresh paired Big Point gap (nominal 95%) |
|---|---:|---:|---|---:|---:|
| Opening | 921301598 | 24 | Sixes 12 → Fours 8 | -6.682 | +0.124 [-0.225, +0.472] |
| Opening | 921302102 | 23 | Fours 4 → Fives 5 | -6.306 | +0.040 [-0.371, +0.451] |
| Opening | 921302587 | 23 | Fives 10 → Fours 4 | -5.904 | +0.546 [+0.189, +0.903] |
| Midgame | 921303755 | 16 | Fours 8 → Sixes 6 | -7.452 | -0.076 [-0.328, +0.176] |
| Midgame | 921301268 | 17 | Fours 4 → Sixes 6 | -4.700 | +0.108 [-0.041, +0.258] |
| Midgame | 921403580 | 17 | Fives 10 → Sixes 6 | -5.337 | +0.218 [-0.037, +0.473] |

| Phase | New triggered roots | Number positive | Root-average paired Big Point effect | Roots with interval below zero |
|---|---:|---:|---:|---:|
| Opening | 8 | 8 | +0.345 | 0 |
| Midgame | 8 | 7 | +0.265 | 0 |

5632 exact boundary queries and 44 cold cross-checks, no fallback.

Five of six archived roots have positive point estimates on fresh paths;
only one is nominally resolved positive. The worst archived midgame
root is still slightly negative on average (−0.076), but the interval
also covers zero and gains. No tested root has a nominal interval wholly
below zero. This does not rule out harmful decisions, and the natural
root panels are intentionally small. Do not tune a number-row veto from
the archived losses alone. Next, independently compare competing Choice
and number proposals at the same stop, where the joint policy currently
gives Choice priority. No live or draft PR edits.
