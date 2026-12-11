# Does exact-first category choice improve scores across a three-turn window?

Base f427afbd49eda94ddc9525c2955fda001ca02b0c. Prelocked starts 4258811000–4258811063 inclusive, sharded 16/16/16/16. One common v1 prefix per game until its actual stop with ten turns left. Each arm uses the exact same physical dice innovations and uses v1 for hold and stop decisions on its own resulting scorecard. No policy sees future dice.

* **V1-prefix:** v1 also chooses the category when there are ten, nine and eight turns left.
* **Ten-only:** exact-first category choice at ten turns, then v1 categories at nine and eight turns.
* **Window:** exact-first category choice at all three stops.

An exact-first scoring choice compares every legal scored successor using the appropriate exact before-roll boundary with nine, eight or seven optimal future turns. Maximum 250,000 states and a 180-second ceiling per aftercard. Cache identical complete cards within a seed, across arms and objectives at the implied horizon. When capped, use already earned BP and category-wise maximum final BP as valid lower and upper values. Keep v1 on ties or if no certified top is strictly superior. No estimated value can replace an exact value. Compare all arms' exact expected total final Big Points from before the first roll of the **same seven-turn horizon** on the scorecards the arms reached themselves. All intervening dice are realized and paired; the final seven turns are integrated exactly. Every game remains in the denominator.

The exact category calculation conditions on a fixed v1 stop and optimal continuation. The experimental hybrid does not optimize future holds/stops during the three-turn window. It can therefore lose on a realized stream and might not have a population advantage, even when each override strictly beats the current v1 alternative under optimal future play. Separate point gains from spot tests do not add.

```sh
bash research/oracle-v58/run_exact_category_window.sh > /tmp/category-window.jsonl
cmp /tmp/category-window.jsonl research/oracle-v58/exact-category-window-results.jsonl
python3 research/oracle-v58/exact-category-window-summary.py /tmp/category-window.jsonl
```

## Results (64 fresh paired games)

| Comparison | Mean expected final BP gain | Nominal paired 95% interval | Better / worse / equal |
|---|---:|---:|---:|
| Ten only vs v1-prefix | +0.03365 | [−0.02051, +0.08781] | 10 / 4 / 50 |
| Full window vs v1-prefix | +0.07613 | [+0.01795, +0.13432] | 20 / 4 / 40 |
| Full window vs ten only | +0.04248 | [+0.01260, +0.07236] | 16 / 1 / 47 |

All 192 exact-first choices in the window were fully solved: 14 better categories at ten turns, eight at nine, and 12 at eight, with no fallback. Forty games had no override, 14 had one and ten had two. The worst full-window result against v1-prefix was −0.52191 BP (seed 4258811035), and the best was +1.28150 (4258811042). Adding the nine/eight scorer to ten-only lost at most −0.09485 in this cohort (4258811048). The intervals reflect sampling variation across paired prefixes and the realized dice within the window; the terminal continuation value is integrated exactly. All arms started the same exact seven-turn solver, so these numbers measure only the preceding scoring policy, not the existing solver's improvement versus deployed v1.

Cold integer comparisons matched all queried cards in the first game per shard; separately compiling and rerunning those four games reproduced their result lines byte for byte. This is a promising pilot, not a basis to claim full-game or all-phase superiority. Next, replicate the frozen window on a substantially larger prelocked set of streams and report performance by initial scratch/positive type and worst losses. A separate exact-control arm can quantify what remains on the table when holds and stops are fixed.
