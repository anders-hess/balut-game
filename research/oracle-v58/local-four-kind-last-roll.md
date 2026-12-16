# Last-roll timing with four matching high dice

Take frozen-policy prefixes on 4,096 new shared dice schedules starting at 935001000. With one roll left, a Balut slot open, exactly four equal fours/fives/sixes, and a positive score available now, tally V1 stops and holds of the four matching dice. Use the first eligible state per phase and decision class per game; hash-select up to four roots per class without using payoff. Opening is 22–28 turns left, middle 12–21. Neither new policy nor Choice-25 exception is introduced.

Compare frozen forced-bank scoring now with keeping all four matching dice and rolling the fifth, then choosing the frozen final score. Integrate every one of the six equiprobable faces exactly, including the 1/6 chance to roll five matching dice; future play before the common exact seven-turn solver is estimated on 48 new paired dice schedules per root (935101000 onward). There were 1,936 deduplicated endpoints and 34 cold parity checks.

| V1 recommendation | Opening games / positions | Middle games / positions |
|---|---:|---:|
| Hold four and roll fifth | 1,417 / 1,714 | 1,653 / 2,088 |
| Bank now | 1 / 1 | 11 / 11 |
| Other hold | 0 / 0 | 0 / 0 |

Among eight sampled V1 chase roots the reroll estimated advantage was +0.221 to +0.389 BP; seven nominal intervals favored rerolling. Among five sampled V1 stop roots the estimate ranged from -0.226 to +0.178. None clearly favored switching to reroll, and one nominal interval favored keeping V1's stop. One of these five is the only opening stop observed. Results do not prove V1 optimal, but they do not justify a timing flip; V1 already chases with near-universal frequency in these positions. No rule adopted. A more promising next experiment is three matching dice plus two distinct singletons, where one can compare holding just the triple to protecting an extra high die on the last reroll.

Run: `node local-four-kind-last-roll.mjs /path/to/exact-boundary-batch > local-four-kind-last-roll.json`. Research only.
