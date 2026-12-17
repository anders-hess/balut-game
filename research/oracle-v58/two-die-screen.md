# Screening first rerolls when V1 releases two dice

Use 96 consecutive frozen-policy prefixes starting at 939701000. Count the first decision with two rerolls left at 22–27 and 12–21 remaining turns. Keep natural V1 three-die holds. Select two roots per phase, different seeds, prioritizing new current bank categories and sorted dice patterns before a deterministic hash. Evaluate the V1 action, the highest V1-ranked other three-die hold and the highest four-die hold when available, plus a positive bank when available. Rank using the value after the next roll with one reroll left. Preserve physical order, including the first matching copies of duplicate held dice, and check the V1 incumbent against its guide value.

For each action, integrate the current ordered pair of replacement faces with weight 1/36; for a single released die each face occurs six times. The next decision sees the unsorted resulting hand. At that point the common policy uses V1 hold/stop and the archived frozen scoring refinements from paired-card-value.mjs. Any later reroll and subsequent turns before the boundary are sampled from the same physical-indexed suffix innovations for all arms. The final seven turns are integrated optimally with the integer solver; cold-check the first endpoint on roots 0 and 3 in both panels.

Six screening suffixes per root from 939801000 + 128i rank all alternatives. Freeze the strongest challenger per root. Nominate if mean improvement is at least 0.06 BP and the lower nominal normal 95% screening limit exceeds zero. Independently measure every frozen challenger against V1 using 16 control suffixes from 939901000 + 128i. Non-nominations retain V1 in the screened policy. Report direct challenger effects separately. No second candidate selection. This small diagnostic sample targets diversity; it cannot estimate whole-game improvement.

Reproduce from this directory with `bash run_two_die_screen.sh > /tmp/two-die.json` and `cmp /tmp/two-die.json two-die-screen-results.json`.

Of 576 opening decisions, 88 had a V1 three-die hold; in midgame the count was 136 of 960. All four selected hands contained triples, spanning threes through sixes. Their immediate frozen bank categories were Balut (scratch, excluded), Fives, Sixes and Fours. This leaves other hand shapes unevaluated.

| Seed | Phase | Best screened alternative | Screen Δ | Independent Δ (nominal 95%) |
|---|---|---|---:|---:|
| 939701094 | Opening | Keep a six with three threes | −0.007 | −0.067 [−0.179, +0.046] |
| 939701052 | Opening | Bank 15 in Fives | −0.022 | +0.059 [−0.354, +0.473] |
| 939701029 | Midgame | Keep a four with three sixes | −0.186 | −0.126 [−0.192, −0.060] |
| 939701017 | Midgame | Keep a five with three fours | −0.116 | −0.145 [−0.303, +0.014] |

No challenger was nominated. The screened policy therefore has exactly zero intervention effect on these four roots. Forcing the best challenger gave −0.004 BP per opening decision (conditional interval −0.234 to +0.227) and −0.135 in midgame (−0.227 to −0.044). Phase intervals use the standard error of the equally weighted mean of the two independent root panels and Welch t degrees of freedom. They quantify suffix uncertainty conditional on these selected roots. The row intervals use 1.96 paired standard errors. Preserve the current policy.
