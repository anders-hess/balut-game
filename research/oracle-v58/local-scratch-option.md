# Which row should take a zero?

This test holds v1's stopping/reroll choice fixed. When v1 scores zero,
compare choosing other legal zeros instead. Unlike the earlier studies
contrasting zero against positive scores, neither arm takes or gives up
immediate Small Points. The hypothesis is that a row with little remaining
potential is a cheaper place for a zero than a row with something worth
preserving. V1's treatment of bonus and competing objectives is not discarded
wholesale: only alternatives at most 0.15 v1 BPIV behind are admitted.

For Straight, Full House and Balut, enumerate the exact BigInt transition
weights for all roll outcomes and holds, including stopping on success. A
whole turn devoted to maximizing the target has probability respectively
0.2610950, 0.3628829 and 0.0460286. For a row with k slots left, consider
h = min(turns left after this decision, k + 2) dedicated opportunities.
For a live Straight or Full House row, a scratch destroys the probability
of k or more successes in h opportunities; for an already-dead row it
destroys none. For Balut, the difference between E[min(k, X)] and
E[min(k−1, X)] is P(X≥k); multiply by two Big Points. For Fours/Fives/Sixes
reuse the exact single-row threshold dynamic program that can defer an
observed score, and compare the old slot count with the reduced count at
fixed h. Reaching an already-met threshold cannot be improved. Choice is
excluded rather than pretending its payoff follows the number-row model.

The candidate switches a zero only if the isolated row cost saving exceeds
0.12 BP. Integer probability enumeration is exact for each stated single
target; the fixed opportunity horizon and independence between rows are
approximations to the full board. The rule cannot rank zeros analytically
with certainty, since small-point bonus, scarcity of attempts and the
competition among rows are not optimized jointly.

The five arms share the same exact seven-turn solver. In 4,096 new games
compare unmodified v1, joint positive scoring, and joint scoring plus the
scratch candidate in either window or both. The incremental contrast is
against joint scoring, not v1 alone. No sample was used to fit the threshold.
Paired whole-game intervals reflect games, not individual switches.

```sh
# Compile the integer boundary solver as in local-score-aware-hold.md.
node local-scratch-option-games.mjs /tmp/oracle-exact
```

## Whole-game result

| Window | Changed games | Scratch switches | Incremental expected BP vs joint (approx. 95%) |
|---|---:|---:|---:|
| Opening | 0 / 4,096 | 0 | 0 (identical decisions) |
| Middle | 43 / 4,096 | 45 | −0.00183 [−0.00539, +0.00173] |
| Both | 43 / 4,096 | 45 | −0.00183 [−0.00539, +0.00173] |

Compared with joint scoring, 8 exact-tail expectations were higher and 34
lower, with 4,054 unchanged. Joint scoring alone was +0.10503 BP
[+0.07644, +0.13363] vs unmodified v1 on these fresh seeds. With new
scratches the comparison was +0.10321 [+0.07438, +0.13203]; that is not
evidence for the scratch change. The study evaluated 5,840 shared boundary
states, plus 16 exact cold comparisons. Don't retain the scratch rule.

To check whether the worst matched game (−5.671 BP) identifies a bad rule
on that specific scorecard, replayed its first and only scratch switch
(Fours 0 → Sixes 0 with 17 turns left), then forced both actions and ran
128 new paired continuations with common joint play and the exact tail.
The conditional estimate was +0.188 BP [−0.016, +0.391], not a repeat
of that large sampled loss and not an established gain. The 256 endpoint
values plus two cold checks are recorded, separately from the whole-game
test. Reproduction: node local-scratch-option-loss.mjs /tmp/oracle-exact.
