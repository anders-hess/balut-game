# Reachable category points after crossing out a field

Full House and Straight are filled categories. Four positive slots secure their points; any crossed-out slot makes those points unreachable. The lower and upper bounds are exact for the category and are verified by enumerating the possible fill/scratch endings of 81 partial slot patterns per category. This is not a bound on the overall value of the move: shifting the other three decisions and the Small Point bonus can matter.

The old aftercard features already included a live-target indicator for filled categories. The problem is therefore not a missing indicator; the fitted value could still favor a much worse crossing-out. Compare the old fixed model and its flexibility extension to the same extension plus a fixed 0.6 times the change in exact Full House/Straight ceiling. The 0.6 scaling is a candidate estimate, not mathematics derived from the rules. Crossing a second slot in an already-dead category does not lose its points twice.

Fresh legal final-roll positions are selected without looking at outcomes. Group by first possible loss, already lost where no first loss is available, or no positive choice. Within phase and group, select up to two differing baseline fields and no repeated seed. Every legal scoring action is valued with paired future dice, eight screening and 24 independent control paths, then a common exact last-seven tail. Dice at the scoring decision are already known. The old opening misses were diagnosis only. All displayed phase estimates refer to the selected cards.

```sh
node filled-category-reach.test.mjs
bash run_scratch_ceiling.sh >/tmp/scratch-ceiling.json
node scratch-ceiling-report.mjs /tmp/scratch-ceiling.json
```

## Results

The fresh 1,024-game census produced 2,323 opening and 4,113 midgame opportunities in the first-loss group, 38 already-dead midgame opportunities, and 16 dry midgame rolls. These are counts of the prefilter, not counts of decisions the model changes. Eight test cards were selected: two opening and six midgame.

The fixed penalty removed four harmful switches from the flexibility model (worst: Full House scratch instead of Balut, −2.754 BP). Opening moved from −2.018 BP/card against frozen v2 to identical choices. Midgame moved from −0.745 to +0.020 BP/card [−0.019,+0.060]. One remaining change was crossing Balut instead of Straight at a dry midgame card, estimated +0.122 BP on that card. Both already-dead controls remained unchanged. This corrects harmful challenger behavior; it does not demonstrate that the corrected policy beats frozen v2. Overall RMSE actually rose slightly, from 0.942 to 0.948 BP. The results are conditional on this panel; no new policy adopted.
