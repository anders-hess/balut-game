# Reroll alternatives when V1 banks a positive score

Across 128 unmodified V1 trace games, the strategy chose to bank a
positive score while a reroll remained 137 times in 768 early
turns (17.8%; 88 games had at least one), and 140 times in 896
middle turns (15.6%; 91 games). The horizons were 23–28 and 16–22
turns left, respectively. This is a frequent class of decision,
not a rule based on a single rare board.

In 16 fixed trace positions (eight per phase, all distinct
games), evaluated every legal reroll against the V1 scoring
action: 148 early holds, 128 middle holds. Used 32 common dice
paths per position and exact optimal last-four values after a
shared V1 continuation. The screen computed 2,780 distinct
boundary values summed across positions. The best observed hold
had a positive mean on two positions per phase. None of the 16
passed the fixed margin and positive nominal interval threshold.
No holding policy was adopted from this pilot.

To check for a missed candidate, a separate diagnostic takes the
highest pilot challenger within each phase, without changing the
screen or extrapolating across all positions. Both had dice
2–2–6–6–6 and nominated holding the three sixes instead of scoring
Full House for 22. One position had one reroll left and 27 turns
to play; the other had two rerolls left and 20 turns to play.
Each is re-evaluated with 256 fresh paired paths and an exact
seven-turn ending after V1 continuation.

| Position | Pilot (exact four) | Fresh paired estimate (exact seven) | Nominal 95% interval |
|---|---:|---:|---:|
| 27 turns, one reroll | +0.256 BP | +0.026 BP | −0.212 to +0.264 |
| 20 turns, two rerolls | +0.447 BP | +0.194 BP | −0.001 to +0.388 |

The second position merits a focused test on untouched boards,
but even it does not clear zero. Neither row is an exact
starting-position value or evidence for a game-wide rule. The
root action is forced, V1 controls the rest until the
exact tail, and the paths are random; only the 1,007 distinct
seven-turn boundary values are exact. No policy or live app
changes.

A useful next test is a preregistered two-reroll eligibility scan
on new V1 traces, followed by exact-tail comparisons at several
untouched 2–2–6–6–6 boards. Treat the one-reroll case separately;
the results do not support pooling it with the two-reroll case.

```sh
bash research/oracle-v58/run_early_bank_hold_audit.sh
node research/oracle-v58/early-bank-hold-audit.mjs --frozen
bash research/oracle-v58/run_early_bank_hold_audit.sh --followup
```
