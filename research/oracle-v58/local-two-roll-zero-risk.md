# Does protecting against a zero improve the first hold?

The last-roll rule that credited scoring overrides did not reliably improve
holds. This experiment targets another decision and signal: when there are two
rolls left and v1 wants to reroll one or two dice, would a nearby hold with
a lower probability of ending the turn with zero score be better?

Follow v1's subsequent within-turn decisions. Enumerate ordered first outcomes
in the dice positions v1 actually releases (important to preserve tie order),
and all second-roll outcome multisets with exact integer multiplicities.
Whether the terminal score is zero does not depend on the ordering of those
final dice. For any first hold, the probability of a zero is an exact fraction
with denominator 7,776² under this frozen policy. Verify that the probability
backup's unpenalized v1 BPIV agrees with v1 at every eligible position.
The expanded Choice-first and number-row policy through 12 turns left is
frozen in all experimental arms and never changes a zero to a positive score.

Add 0.5 BP of penalty per unit probability of recording a zero. Switch the
first hold only if the alternate reduces zero probability by at least five
percentage points and improves the penalized objective by more than 0.02 BP.
This treats a lower-tail outcome as a feature, not as the user's objective:
success is judged on actual expected final Big Points, not the proxy.
Keep v1's second hold, stopping, and the same scoring policy in both arms.

Evaluate on 2,048 new paired games, for the opening (28–22 left) and middle
(21–12 left) separately and jointly. All arms, including the unmodified v1
comparison, have the same exact seven-turn solver. The primary baseline is
the expanded scoring model without this new hold change. No live changes.

```sh
# Compile the integer boundary solver as in local-score-aware-hold.md.
node local-two-roll-zero-risk-games.mjs /tmp/oracle-exact
```

## Results

| Window | Changed games | First-hold changes | BP/game vs expanded scoring (approx. 95%) |
|---|---:|---:|---:|
| Opening | 428 | 473 | −0.02668 [−0.06609, +0.01274] |
| Middle | 559 | 675 | −0.00850 [−0.04251, +0.02552] |
| Both | 872 | 1,177 | −0.02934 [−0.08141, +0.02274] |

On the baseline path, there were 4,281 eligible opening decisions and 7,155
eligible middle decisions. 1,757 and 3,268 respectively had at least a 5%
chance of a terminal zero. Thus this is a common enough decision to measure;
lowering zero risk still did not improve expected points. In the first
window's worst path (seed 923102220), the modeled zero probability did fall
from 23.7% to zero, but terminal value for the matched game fell by 6.91 BP.
A single matched game is not a conditional regret estimate.

The expanded score-only candidate still gained +0.22718 [+0.17412, +0.28024]
over v1 in this batch. The joint first-hold change reduced that point estimate
to +0.19785 [+0.12739, +0.26830]. This is not a gain from introducing the hold
rule. Evaluated 4,415 shared and 16 cold exact boundary values. Reject the
first-hold change; retain the score-only research baseline.
