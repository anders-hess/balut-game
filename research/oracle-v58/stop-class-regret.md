# Five-turn STOP versus ROLL

Fixed block 3970000000–3970000127. Follow v1 through its actual rolls on the turn starting with five turns left. All 128 games reach the first decision. One stops there, leaving 127 second decisions. No replacement. Earlier stop/hold audits used different horizons or conditioned on a reroll.

| Rerolls left | v1 class | Observed | Wrong class | Total class regret (BP) | Mean per error | Total within-class regret (BP) |
|---:|---|---:|---:|---:|---:|---:|
|2|STOP|1|0|0|—|0|
|2|ROLL|127|0|0|—|2.407445|
|1|STOP|10|1|0.025827|0.025827|0|
|1|ROLL|117|2|0.024616|0.012308|2.328751|

STOP maximizes over open categories. ROLL maximizes over legal holds rerolling at least one die. The second step after a first reroll may stop immediately. Both classes optimize all subsequent choices, including the four full turns left after scoring. Class regret compares the optimal classes. Within-class regret compares the best action in v1's class with the specific action it selected. No optimal class ties occurred. Mean class regret across all observed decisions was zero with two rerolls and 0.000397 BP with one. The larger within-ROLL losses reflect concrete dice choices. These conditional position values do not yield an additive whole-game effect.

Two examples with one reroll left (BP rounded; exact integer values and full cards in fixture):

* 3970000019, dice 6 4 2 5 3. v1 scored Straight for 20. Best STOP 7.227089, best ROLL 7.252916. Stopped early by 0.025827 BP.
* 3970000060, dice 5 5 3 6 5. v1 held three fives and a six. Best STOP 6.449949, best ROLL 6.435001. Rolled late by 0.014948 BP even granting the best hold.

Restricting the category when banking to the forced v1 final-roll scorer, while retaining optimal timing, holds and subsequent four turns, changed the class comparison sign in 0/128 and 2/127 positions respectively. This is a scoring sensitivity check. The small conditional denominators, especially for immediate stops, limit extrapolation.

Run from this directory with bash run_stop_class_regret.sh > result.json and compare with gzip -dc stop-class-results.json.gz. For each row divide the integer numerators by 7776 raised to (12 + left). The JavaScript recursion checks total outcome weights and independently reproduces every optimal hold numerator and best immediate score from the native integer solver. Both use the same four-turn leaf values. No midgame policy or whole-game gain was evaluated.
