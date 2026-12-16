# Last-roll choice with two pairs and Full House still live

On 4,096 new frozen-policy prefixes (935401000 onward), find two distinct pairs with the higher face at least four, one reroll left, and an open, unspoiled Full House row. Keep the higher pair alone or both existing pairs. Continue from each result with the same frozen scoring policy; the latter includes no new Choice-25 exception or other scoring change.

Holding both pairs completes Full House with probability exactly 2/6 and cannot produce Balut. Holding only the high pair gives exactly 20/216 Full House and 1/216 Balut. Enumeration verifies those counts and collapses ordered outcomes to 14–21 versus 3–5 distinct scored boards per tested root. It does not assume the solver always scores Full House when rolled. The early/middle continuations are estimated on 32 disjoint paired futures per root from 935501000 onward; the last seven rounds are exact in both arms. There were 8,868 deduplicated endpoints and 130 cold checks.

| V1 action | Opening positions (games) | Middle positions (games) |
|---|---:|---:|
| Hold both pairs | 4775 (2867) | 4489 (2535) |
| Hold high pair alone | 1116 (965) | 2031 (1534) |
| Other reroll | 190 (183) | 456 (424) |
| Stop | 8 (8) | 75 (73) |

Hash-sample four distinct first occurrences of each tested hold by phase. No opening switch cleared its nominal interval. In the middle, three roots clearly favored the V1 hold. One middle root favored switching from both pairs to the high pair only, by +0.054 BP [0.001, 0.108], at t14 with pairs 1 and 6 and one Full House slot left (seed 935402737). That borderline interval is unadjusted across the 16 roots and is a nomination only. No new rule adopted.

Next: independently resample that root and sample disjoint matched middle roots before payoff, contrasting low pairs with a higher pair of sixes and last-slot Full House status. Track the option value of sixes and the scored category on each roll. No app or PR edits.

Run: `node local-two-pairs-last-roll.mjs /path/to/exact-boundary-batch > local-two-pairs-last-roll.json`.
