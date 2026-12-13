# Does an exact dedicated-slot threshold feature improve the Choice fork?

Choice 28 versus Sixes 24 looked different on different scorecards.
To expose the role of the remaining slots, model the odds of achieving
each threshold with a simple dedicated-turn policy. For a number category
keep the target face across three attempts. For Choice keep sixes and
reroll all others until the attempts are exhausted. The per-die integer
weights over 216 sequences are respectively `[125 fail, 91 hit]` and
`[25,25,25,25,25,91]` for faces 1–6. Convolve five dice per remaining
slot. The numerator and denominator of the probability under this
policy are exact integers; convert to floating point for the fit.

This probability is **not** the real game's threshold probability or a
bound on the continuation value. The simplified policy does not compete
with other categories, defer filling a slot, or optimize Choice holds.
It is a card-dependent feature, not a replacement for the game's solver.

Train on the frozen 64 local Choice-vs-Fives/Sixes positions from the
previous pass, using their independent 24-path expected endpoint
differences as labels. Freeze separate opening and midgame ridge fits
(penalty 0.20, +0.10 BP switching cutoff). The control uses switch
direction, between-action Small Point difference and the V1 scoring gap.
The quota fit adds three differences in after-action threshold odds.
Compare both fits independently against V1 on 2,048 new natural
paired game streams. Only positive Choice versus the highest-ranked
positive Fives/Sixes score can change, and only where V1 would bank
one of those two options. The same optimal final-seven calculation
is used in all arms, with exact signed endpoint differences. No
action is called mathematically optimal in the opening or midgame.

```sh
bash research/oracle-v58/run_local_choice_quota_games.sh
```

| Window / fit | Changed games | Better / worse endpoints | Δ expected final BP/game | Nominal 95% interval |
|---|---:|---:|---:|---:|
| Opening control | 329 / 2,048 | 226 / 102 | +0.05090 | +0.02450 to +0.07730 |
| Opening quota | 308 / 2,048 | 206 / 101 | +0.04930 | +0.02342 to +0.07518 |
| Midgame control | 497 / 2,048 | 355 / 139 | +0.07141 | +0.04769 to +0.09513 |
| Midgame quota | 535 / 2,048 | 373 / 159 | +0.06753 | +0.04189 to +0.09316 |

1,736 exact endpoint queries (unique within worker); identical endpoints
cancel. The direct feature increment was −0.00160 (−0.01477 to +0.01157)
in the opening and −0.00388 (−0.01563 to +0.00787) in the midgame.
The three mathematically defined features add no demonstrated benefit.
The simpler, narrow pairwise fit **does** beat V1 on this evaluation in
both tested windows. It is the candidate to freeze for confirmation, not
evidence of an improvement across all early or middle turns or facets.

The worst control opening prefix changed Fives 15 to Choice 25 (seed
918701322, −4.83 final BP at its evaluated boundary); worst midgame
control changed Sixes 18 to Choice 25 (918701932, −3.39). Quota also
lost −4.20 midgame when it switched one Sixes 18 and one Sixes 24
to Choice. These are trajectory differences on paired rolls, not
conditional regrets at the original score decisions. Test the frozen
control on a second disjoint natural cohort, with window-separated and
combined arms predeclared, and identify any distribution shift or
regression before adoption. No changes to the live app or draft PR.
