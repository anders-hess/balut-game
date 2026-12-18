# Two future hands competing for remaining categories

Hypothesis: spending a slot now changes the value of the next hand by changing which field the following hand can use. Reuse the one-hand joint-opportunity model as the matched control. Add exactly one feature: V2 − 2 V1 + V0 on each aftercard. V0 is booked total Big Points, including bonus. Vh is expected booked total Big Points after h mandatory fair hands, with one legal field chosen per hand and no rerolls. At each step maximize expected continuation after observing only the current hand. Reusing a field requires a remaining slot. Zeros consume slots, and the actual scoring function handles threshold crossings, filled categories and total-score bonuses. This measures the departure from adding the same one-hand gain twice. The restricted two-turn DP is exact in its own game; it gives neither the final-game value nor a bound on it.

The 252 hands carry their exact integer multiplicities for each of two independent throws. Maximize over fields after every draw. Aggregate conditional values before choosing the first field, with denominator 7776². The ordered one-category test checks scaling against an independent count. Coefficients use 72 archived paired scoring contrasts, identical BPIV offset, ridge .25 and +.05 BP decision margin in both models; no parameter search. Fresh control seeds start at 946001000, selection hashes at 946101000, control continuations at 946201000. Match the published panel design (256 games, 6 distinct boards per phase, 3 zero alternatives per phase); alternatives and recommendations are independent of control outcomes. Score selection alone varies at one known stop. All branches use frozen v2 scoring and v1 hold/stop afterward, the same physical streams and exact seven-turn value. Every control also evaluates v1's original field. Target is mean per selected board, not per all phase positions.

~~~sh
bash run_category_competition.sh multi > /tmp/multiturn.json
cmp /tmp/multiturn.json multiturn-control.json
node multiturn-check.mjs
node multiturn-fit.mjs /tmp/multiturn.json > /tmp/multiturn-fit.json
cmp /tmp/multiturn-fit.json multiturn-fit-results.json
python3 multiturn-report.py
~~~

## Results

696 eligible opening and 1,250 midgame opportunities in the census; 12 selected cards and 288 paired continuations. On the complete panel RMSE fell from 0.5953 to 0.5725 BP. Incremental recommendation effect was exactly zero on all 12 observed cards: both fits made the same two positive-field changes and accepted none of six scratch alternatives.

| Phase | RMSE one → two | Switches | BP/card vs frozen v2 (nominal 95%) | BP/card vs v1 field |
|---|---|---|---|---|
| Opening | 0.794 → 0.761 | 2/6 | +0.0115 [−0.0760,+0.0990] | +0.1070 [−0.1479,+0.3618] |
| Midgame | 0.281 → 0.275 | 0/6 | 0 on all sampled cards | 0 on all sampled cards |

The shared opening changes were Full House → Choice (+0.1633 BP, prefix 946001243) and Fours → Fives (−0.0942 BP, prefix 946001077). Net for both models over all cards was +0.0058 [−0.0302,+0.0417] vs frozen and +0.0535 [−0.0564,+0.1634] vs v1 field with the identical subsequent continuation. Intervals use paired card means, not independent suffixes as independent boards. Six cards per phase do not establish transfer. No adoption.
