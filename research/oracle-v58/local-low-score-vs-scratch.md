# A low positive score versus an inexpensive scratch

The earlier broad scratch screen compared any positive score with a
zero, nominating the other action by a fixed-category value. Here the
positive side is deliberately capped at **12 Small Points**. For a V1
positive score, the rival is a zero that leaves the category's
algebraic Big Point ceiling intact; if none exists, skip the root.
For a V1 zero, nominate a positive score no higher than 12, ranking by
least immediate ceiling loss, then the ordinary V1 stop value.
A retained ceiling does not mean a slot is actually free: using it can
still depress the chance of hitting the threshold and lower the
Small Point bonus. The paired evaluation prices both effects.

Hold the stop decision fixed. Scan disjoint natural V1 prefixes for
12 first eligible roots in each direction and phase (22–24 or 15–18
turns left). Freeze both contenders before the suffix samples. Use the
same V1 continuation with the frozen simple Choice gate in both arms
until the final seven turns, which are evaluated exactly. The early
decision value remains estimated. The first 16 paths nominate switches
at +0.10 BP or higher; the 32 disjoint paths estimate the out-of-sample
contrast. Report forced and gated results separately; the gated screen
uses diagnostic reruns and is not an online policy. Counts are stratified
and do not measure typical game frequency.

```sh
bash research/oracle-v58/run_local_low_score_vs_scratch.sh
```

| Phase | V1 → rival | Selected | Forced Δ final BP/root (nominal 95% interval) | Gated Δ |
|---|---|---:|---:|---:|
| Opening | zero → low | 1/12 | −0.307 [−0.474, −0.140] | −0.022 |
| Opening | low → zero | 2/12 | −0.352 [−0.546, −0.157] | −0.072 |
| Midgame | zero → low | 3/12 | −0.327 [−0.611, −0.042] | −0.024 |
| Midgame | low → zero | 2/12 | −0.426 [−0.689, −0.163] | +0.020 |

Gate positives: two of eight nominations, one at only +0.013 BP.
The positive midgame cohort estimate is not reliable (95% interval
−0.024 to +0.065), and the other three are negative. The largest
gated loss was −0.879 BP on an opening Fours 4 → Fives zero.
The best nominated rival was +0.268 on a midgame Sixes 12 → Fours
zero: Fours was already unreachable with one slot left and taking
12 would have required 30 from the last Sixes slot. A different
midgame Sixes 12 → Fours zero on an already-dead Fours row,
requiring only 24 next in Sixes, lost −0.194 and was not nominated.
Those two boards are not a rule. They suggest testing the probability
of repairing the positive row, rather than only testing whether its
ceiling survives.

All 4,556 deduplicated exact endpoint values completed, with 96 cold
parity checks. No new rule adopted and no app or PR edits.
