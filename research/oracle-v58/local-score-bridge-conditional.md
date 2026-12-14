# Decision-level downside audit for the 8–11-turn score bridge

The full-game replication found a positive average but several large simulated
prefix losses. We recovered the four actual score switches in the three worst
replication games, then froze those positions and compared each of the two
score assignments under a common continuation on new randomness. Separately,
we took the first four eligible overrides per remaining-turn count at 8, 9,
10 and 11 from the disjoint stream beginning at seed 926001000, accepting no
more than one per game and without observing any outcome before selection.

At eight turns remaining, forcing the score leaves seven exact turns, so there
is no simulation error in the reported scoring comparison. At nine through
eleven, the joint baseline determines the intervening actions under shared
fresh rolls; the final seven turns are exact in both arms. There are 192 paired
paths per simulated position, in two halves used only as a stability check.
The 1,997 canonical boundary inputs include 14 cold/shared cross-checks.
These comparisons are conditional on having chosen to score; they do not
establish stopping optimality.

## The selected downside positions

| Replication seed | Turns left | Override vs. original | Big Points |
|---|---:|---|---:|
| 925904430 | 9 | Choice 24 vs Sixes 12 | −0.12556 [−0.17016, −0.08096] |
| 925904430 | 8 | Choice 25 vs Sixes 12 | **−1.04353 exactly** |
| 925904290 | 10 | Choice 23 vs Fives 10 | +0.19755 [0.10459, 0.29051] |
| 925901038 | 11 | Fours 4 vs Sixes 12 | +0.22962 [0.08259, 0.37665] |

The two genuinely bad switches were on the same simulated game, not two
independent failures. Conversely, two large prefix losses were locally
positive under independent continuation. Treat the displayed normal intervals
as descriptive, board-conditional, and not adjusted for multiple comparisons.

For the 16 fresh changed boards, mean conditional deltas by turns remaining
8/9/10/11 were respectively −0.0213, +0.1675, +0.1934 and +0.3201.
These are tiny unweighted groups of four changed boards, not whole-game gains
or an estimate of all boards. At eight turns, two fresh exact comparisons were
negative and two positive. The observed downside supports testing exact
category ranking at eight turns when the player has already chosen to score,
with paired full-game and latency tests before any integration. It does not
support a blanket Choice-25 restriction or a change to the stop/hold policy.

Reproduce: node research/oracle-v58/local-score-bridge-conditional.mjs /path/to/helper
with the same exact batch helper as the preceding bridge replication.
