# Does keeping three sixes transfer to other Full Houses?

A previous diagnostic found a small positive average for holding
the three sixes from 2–2–6–6–6 rather than taking Full House 22,
plus a clear loss on a board where the Sixes category was full.
This test freezes the condition that at least one Sixes slot is
free, widens the discarded pair to all five other faces, and uses
entirely new trace and continuation seeds.

On a first roll with 16–22 turns remaining, V1 must bank the
Full House. There were 186 games with at least one such decision
out of 8,192 ordinary V1 games. The new comparison takes the
first four eligible distinct games for each pair face and uses
each game at most once. It compares exact final-seven endpoints
under V1 continuation, with 36 equally weighted first-reroll
outcomes and four independent paths per outcome. The 20 sample
boards are balanced by pair face. To estimate a combined effect,
weight each face by its qualifying frequency in the trace scan.
Also report the subset excluding twos, to distinguish transfer
from revisiting the original pattern.

## Results

The broader rule estimated +0.019 BP per eligible position,
with a nominal interval of −0.074 to +0.112. Excluding twos,
the estimate was +0.013 (−0.085 to +0.111). These come from
2,880 paired paths and 5,636 distinct exact boundary values.
Neither is stable evidence of transfer. The signed, first-order
gain per game is about +0.0004 BP, not a whole-game result
(the trigger can occur more than once).

| Discarded pair | Qualifying turns in 8,192 games | Mean BP delta, four test boards |
|---|---:|---:|
| Ones | 24 | +0.137 |
| Twos | 31 | +0.047 |
| Threes | 45 | −0.194 |
| Fours | 39 | +0.098 |
| Fives | 50 | +0.074 |

The table is diagnostic, not five validated policies. The worst
board (pair of threes) had two empty Sixes slots and still lost
−0.654 BP (nominal −0.978 to −0.330), so the Sixes-open test does
not remove the downside. Keep V1 for this blanket rule. Avoid
retuning on the same small pair groups; move on to a more common
decision with a value estimate that uses the full scorecard.
Only research code changed.

```sh
bash research/oracle-v58/run_sixes_house_family.sh
node research/oracle-v58/sixes-house-family.mjs --frozen
node research/oracle-v58/sixes-house-holdout.mjs --frozen
```
