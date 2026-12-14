# Commit now or leave one more die free after the first roll

Last-roll audits do not cover the initial decision, when the next roll
can change the target category. This experiment takes v1's first-roll
hold of two or three dice and compares changing exactly one held die:
either add one available die to the hold or drop one held die. Unlike the
last-roll pressure heuristic, both arms can redirect after observing
the second roll, and use the same frozen scoring policy (including Choice
and bonus competition) and the same v1 second-roll hold policy.

The three positions per phase/direction are drawn from new distinct v1-path
games; the first eligible first-roll position per seed is used only if
its best v1-ranked neighbor is within 0.20 v1 BP. Opening has 22–28 turns
left, midgame 12–21. This is a screened, balanced panel, not the distribution
of random player turns, and it does not include all possible holds.

Exactly enumerate both reroll distributions and stop branches under the
frozen policy. Each arm's integer weights sum to 7776 squared; a second-roll
stop absorbs all remaining chance mass. Equivalent scoring outcomes are
coalesced for each root, and equivalent exact boundary states are coalesced
by the actual encoded solver input. The first 16 suffix paths nominate a
switch and the next 16 apply a one-sided screen with a +0.02 BP buffer;
48 disjoint paths measure held-out estimates. The last seven turns are exact
for both arms. First-turn enumeration and exact tail do not make the
estimated whole-game gap exact, nor optimize the frozen second-roll policy.

Use the same exact batch build as the wide-reroll audit:
`node research/oracle-v58/local-first-roll-commitment.mjs /path/to/exact-batch`.
Validate the saved output with `node research/oracle-v58/local-first-roll-commitment-checks.mjs`.

## Held-out result

12 fresh positions (6 opening, 6 midgame), 403 coalesced post-score
actions and 31,072 exact seven-turn boundary boards, with 24 separate
cold checks. Root/suffix pools start at 925701000 / 925801000. The
independent teacher confirmed **zero switches** in either phase. The
naive selector picked one opening change and no midgame change. That
change was +0.00248 Big Points with nominal interval [−0.05663,+0.06160]
and individual paired paths from −0.599 to +0.517. Its panel result was
+0.00021 BP per tested position [−0.00020,+0.00061].

This does not show improvement from adding or dropping one held die
with v1's later reroll decisions held fixed. No policy was promoted or
tested at whole-game scale after this screen. A different next test
should change the conditional scoring target or second-roll guidance,
rather than only resizing the first hold once more.
