# Direct continuation search with two rolls left

This pilot switches from fitting a scorecard proxy to selective lookahead
at choices after the first roll. On natural positions where v1 either
banks or rerolls only one die and a positive bank is available, compare
v1 against two restricted alternatives: another one-die hold and the
positive bank, or the two strongest one-die holds when v1 banks. Choose
these before seeing any suffix results. This does not cover multi-die
first holds.

- Sample by hash from 384 fresh prefixes starting at 939401000, up to two
  roots per phase and v1 bank/hold class, preferring different score fields.
  Score and hold recommendations in the prefixes stay frozen.
- Calculate the first rerolled die's six outcomes exactly. For each
  outcome, v1's next hold/stop with frozen v2 scoring controls the remaining
  roll and later turns; subsequent draws are Monte Carlo until the common
  exact seven-turn continuation.
- Use 12 common discovery draws per root (939501000 onward) to nominate
  the strongest of the two forced alternatives only when estimated gain
  is at least 0.06 BP and its nominal path interval has a positive lower
  bound. This is a screening threshold, not simultaneous statistical
  certification.
- Freeze each qualifying nominee and test on 24 entirely new common draws
  (939601000 onward). If a phase has no qualifying position, audit its
  strongest nonqualifying candidate on the same independent control
  protocol for diagnosis; this does not change policy.
- Cold-check one exact endpoint every third root. At no point does this
  experiment modify the current game.

Run with the usual exact seven-turn helper:
```sh
node research/oracle-v58/selective-first-roll.mjs /path/to/exact-boundary-batch
```

## Results

The screen found 983 eligible position occurrences; eight distinct prefixes
were audited, spanning six score fields and split between bank and reroll
baselines in each phase. All 16 alternative actions were directionally worse
than V1 in discovery, and **none** qualified for a switch. There were 431
within-root exact boundary endpoints in discovery and 191 in control.

| Phase | Strongest screened alternative | Independent control vs v1 (BP) |
|---|---:|---:|
| Opening | −0.088 | −0.315 [−0.804,+0.173] |
| Midgame | −0.007 | −0.244 [−0.527,+0.039] |

For example, on 5-2-5-6-6 in the opening, the strongest alternative kept
2-5-6-6 instead of 5-5-6-6. Its nominal control interval spans zero, so
the test does not prove which is mathematically better; it gives no reason
to override V1. Do not retain a new rule. Before concluding anything broader
about the first decision of a turn, test different hold sizes, especially
two dice rerolled, and seek richer within-turn alternatives than the
restricted single-die pilot.
