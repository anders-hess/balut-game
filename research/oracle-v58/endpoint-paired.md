# Paired four- and seven-turn endpoint audit

Base 1fb1d467001882185d257ee40b8ac3b222bfc443. Reuse all 64 factorial
pilot seeds 3940000000–3940000063. No exclusions or refitting. Freeze the
earlier positive category overrides and their internal scenario namespace
4020000000 as before. A material shift was defined before simulation as
at least 0.25 BP in absolute value in a within-game contrast.

The original runner now has an opt-in paired endpoint. Each arm plays the
same prefix just once. Store the actual turn-seven scorecards and the arm
index into that game's deduplicated cards (v1, opening, middle, both).
A integrates all seven turns optimally. B starts from the identical
card, applies unmodified v1 on the game's original innovations at turns
7, 6 and 5, then integrates the last four turns optimally. Every exact
query must succeed on its declared horizon. All earlier overrides and the
midgame scorer's internal four-turn solver remain frozen.

For each root compute each arm contrast and then A minus B at a common
integer denominator, prior to conversion to BP. The primary contrast is
the change in both-minus-v1; also report the isolated rules, midgame added
to opening and factorial interaction. Nominal 95% intervals use the
paired standard error across games; they are descriptive and unadjusted.
The absolute arm endpoint change is a different quantity from the change
in a rule's gain over v1. For a fixed board A is at least the expectation
of B over fresh rolls because v1's continuation is feasible. A realized
three-turn run can beat that expectation and even A.

Secondary panel fixed in advance: first 16 seeds, eight fresh streams
4030000000+8i+j per root, reused across its four arms, separate from the
actual rolls and model scenarios. Average B within each root first; the
sample size is 16 rather than 128. Compare with original B on those same
16 roots. This is a noise diagnostic, not an independent population test.

From this directory:
```bash
ORACLE_PAIRED_ENDPOINT=1 bash run_combined_seven.sh > /tmp/endpoints.json
gzip -dc endpoint-paired-results.json.gz | cmp - /tmp/endpoints.json
```
The merge checks all seeds, arm values, changes and distinct-card counts
against the parent archive. The first root also checks cold/shared seven-turn
values; an independent single-root run was compared against the main run.

## Findings (BP/game)

| Contrast | B | A | A minus B [nominal 95%] | Material changes / 64 |
|---|---:|---:|---:|---:|
| Opening vs v1 | -0.01085 | +0.01097 | +0.02181 [-0.07510,+0.11872] | 6 |
| Midgame vs v1 | +0.02728 | -0.01452 | -0.04180 [-0.21367,+0.13008] | 23 |
| Both vs v1 | +0.07885 | +0.05971 | -0.01914 [-0.23884,+0.20056] | 26 |
| Midgame added to opening | +0.08970 | +0.04874 | -0.04095 [-0.21548,+0.13357] | 22 |
| Interaction | +0.06242 | +0.06327 | +0.00084 [-0.09586,+0.09755] | 5 |

No contrast established a gain at either endpoint. Opening and midgame alone
flipped sign; neither sign is robust. Both-vs-v1 rose in 13 games, fell in
23, and tied in 28 from B to A. Worst combined loss vs v1 was -3.630 at B
and -1.564 at A. The archived summaries include intervals, extreme values
and sign counts separately for all endpoints and contrasts.

For v1, opening, middle and both, mean *absolute* A minus B values were
+0.18840, +0.21021, +0.14660 and +0.16926 BP; A was below realized B on
25, 24, 27 and 27 prefixes respectively. The combined rule's absolute gain
from integrating seven turns was smaller than v1's on average, giving the
negative primary contrast despite positive absolute shifts for both arms.

On the same first 16 roots, the primary shift was +0.16324
[-0.16102,+0.48749] using their original continuation, versus -0.16580
[-0.37485,+0.04325] averaging eight fresh continuations. That sign reversal
shows sensitivity to continuation draws; neither estimate resolves a
systematic endpoint effect. The pilot has only 64 roots and remains
inconclusive about a combined policy gain or a true interaction.
