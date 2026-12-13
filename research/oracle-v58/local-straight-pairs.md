# What is it worth to leave a Straight slot open?

The previous frozen afterstate scoring model sometimes gave up Straight 20,
with large midgame losses. Instead of refitting a general scoring rule,
measure the choice on the actual scorecard. At a V1 decision to bank a
positive score where Straight also pays, compare two legal choices: take
Straight or take the highest-ranked positive non-Straight according to V1.
This includes both directions: spend Straight if V1 saves it, or save it
if V1 spends it. All other decisions use V1 up to the exact seven-turn
boundary. Stop timing and dice holds are not being tested.

Take 24 natural positions per phase (22–24 and 15–18 turns remaining),
one first eligible position per independent V1 prefix, without looking
at future dice. Starting from the same scorecard and roll, score each
choice and replay both on the same future stream. Integrate the last
seven turns exactly. Independent seeds are used for each position and
for the 16-stream selection panel vs. the 24-stream validation panel.
Override only if selection favors the non-V1 action by 0.10 BP or more.
This is a fixed research gate, not a practical in-app recommendation.

For each phase, score the actual selection rule on untouched streams:
include zero for roots that were not switched and use the root, not each
rollout, as the unit for approximate paired intervals. The comparison
is conditional on this eligibility screen, not average gain per whole
game. The remaining continuation is only exact in its seven-turn tail.
These estimates are not exact early-game action values or bounds.

```sh
bash research/oracle-v58/run_local_straight_pairs.sh
```
The runner cross-checks shared vs. cold exact values on the first pair
in each worker, verifies phase coverage and disjoint seeds, and records
the position, exact signed sums, and independent estimates for each root.

## Results (held out)

| Position | V1 chose Straight | Proposed switches | Save Straight minus score it, final expected BP/root | Approx. 95% interval |
|---|---:|---:|---:|---:|
| Opening | 24/24 | 0 | −1.571 | −1.787 to −1.354 |
| Midgame | 24/24 | 0 | −1.453 | −1.653 to −1.254 |

All 48 held-out root estimates favored scoring Straight; sample
means for saving it ranged from −2.72 to −0.51. This direction held
for both Straight 15 and 20. The guard made no changes, so its improvement
over V1 was exactly zero on the paired evaluation. There were 3,840 exact
endpoint queries plus the cold checks, with no numerical fallback.

The sample naturally contained no V1 decisions to save Straight.
The test did not establish that the reverse switch is good or bad.
Nor did it measure the frequency of these forks in whole games.
Do not promote a universal Straight rule or change live advice.
For the next test, sample two positive-score opportunities where V1
actually chooses both directions with appreciable frequency (for example
Choice versus Sixes or Fives). Compare the paired continuation values
in each direction on independent roots, then validate any candidate
at natural frequency in full games.
