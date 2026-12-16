# Last roll with three equal high dice and a high singleton

For exactly three matching fours/fives/sixes plus distinct singletons (higher singleton 5 or 6), compare holding only the triple versus additionally holding the higher singleton. Require one reroll remaining and an open Choice slot. Start from 4,096 new frozen-policy prefixes (935201000 onward); census V1's action and hash-sample four distinct first occurrences of each tested hold by phase. Stops and other holds are counted but not switched.

Enumerate the two-die hold's 36 equally likely ordered outcomes and the one-die hold's six outcomes exactly. Protecting the singleton raises the minimum raw Choice score by face minus one and removes the 1/36 Balut chance from those two actions. The bank policy after the forced throw is frozen V2 in both arms. Assess each state on 32 disjoint paired futures (935301000 onward), with the same exact final seven turns. Compared 5,257 endpoint boards; 81 cold parity checks matched.

| Incumbent action | Opening positions (games) | Middle positions (games) |
|---|---:|---:|
| Hold triple alone | 2591 (1953) | 2765 (1993) |
| Protect higher singleton | 21 (21) | 314 (302) |
| Stop | 8 (8) | 85 (83) |
| Other reroll | 0 (0) | 44 (43) |

A positive result means that protecting the singleton helps. None of the eight incumbent triple-only roots clearly favored protecting; five nominally favored keeping the triple alone. Of the eight incumbent extra-die holds, three favored the existing decision at nominal 95%; none clearly favored removing the extra die. One middle incumbent triple-only case gave a small uncertain gain for protecting (+0.035 [-0.018,+0.088]). There is no new rule or phase-wide claim. Unlike the preceding four-of-a-kind timing case, the extra-die hold is a recurring decision, but V1 already appears to make the trade-off well in this sample.

Next investigate two distinct pairs plus one singleton with one reroll, where holding both pairs gives an exact 2/6 chance to complete Full House and precludes Balut; holding one pair opens alternative high scores. Quantify frequency, frozen scorecard context and the exact roll distribution before proposing a switch.

Run: `node local-triple-protect-high.mjs /path/to/exact-boundary-batch > local-triple-protect-high.json`. Research only.
