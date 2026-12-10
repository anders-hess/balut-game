# Keeping three sixes instead of scoring Full House 22

A fixed diagnostic from the prior early-bank audit compared
scoring 22 immediately to holding the three sixes on
2–2–6–6–6. This is a new, disjoint V1-trace sample limited
to first rolls (two rerolls remaining), 16–22 turns left,
and cases where V1 actually chooses Full House 22. We do not
pool cases with only one reroll left.

In 8,192 V1 games, 78 first rolls in that phase produced those
dice. V1 banked Full House 22 in 39 of them, in 39 distinct
games (0.476% of the games). The first 16 eligible games
provide one untouched test board each; no board was chosen
based on estimated gain.

At every board, the two forced actions share the same future
random innovations. The candidate releases the two twos.
Enumerating the 36 ordered outcomes on those released coordinates
exactly, then sampling four independent paths within each
stratum, removes noise from the distribution of that first
replacement pair. V1 controls subsequent decisions until both
arms reach their exact final seven turns. These are estimated Q
differences under that fixed continuation, not exact optimal
starting moves or observations of played-out whole-game scores.

## Results

Across 16 boards and 2,304 paired paths (4,507 distinct exact
boundary values), holding the three sixes averaged **+0.085 Big
Points per eligible board** (nominal board-level 95% interval
+0.024 to +0.146). Fourteen board estimates were positive, but
none individually ruled out zero. One board was clearly negative:
−0.276 BP (−0.541 to −0.011). Its Sixes row was already full; it
was the only such board in this sample. That is a plausible
moderator, not a validated new gate. Preregister a Sixes-open
gate before testing the untouched positions or a new seed range.

Even the positive aggregate is a small, conditional signal.
Multiplying the estimated conditional gain by the observed
game incidence gives roughly **+0.0004 BP per game** as an
order-of-magnitude estimate, not a whole-game result. Do not
adopt a blind override or generalize to other dice, turn phases,
or reroll counts. The app here is unchanged.

```sh
bash research/oracle-v58/run_sixes_house_holdout.sh
node research/oracle-v58/sixes-house-holdout.mjs --frozen
```
