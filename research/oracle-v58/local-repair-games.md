# Does a repair probability justify a scratch?

The previous low-score screen nominated a scratch if it left the
algebraic ceiling intact, which did not reliably beat V1. This policy
changes the valuation: model the probability of repairing a number row
when play can dedicate one fresh, three-roll turn to each remaining
slot. For each such turn, keeping the desired face and rerolling every
miss maximizes the number of matches. A single die then hits with
probability 91/216. For a row with k slots, the count of future matches
is binomial with 5k trials. Compute the tails using exact integer
weights, with tests for zero, one and a five-of-five completion.

This is an exact probability **under the dedicated-turn assumption**,
not the probability of completing the row under optimal whole-game
play. Slot competition and bonus covariance are not modeled.
On a V1 stop with at most 12 points in Fours, Fives or Sixes and at
least two slots left, consider switching to a zero in a different
number row whose threshold is already mathematically unreachable.
Require the dedicated probability after banking the positive score
to be at most 25%. Price the preserved chance at two Big Points,
add V1's difference in small-point bonus valuation, and switch only
if the sum exceeds +0.15 Big Points. Do not change any hold or stop.
These restrictions were fixed before testing the fresh seeds. This
tests a runnable policy and not a per-root suffix nomination.

Use paired starts, unchanged V1 prefix as the comparison arm, and the
same exact final seven turns in all arms. Test opening and midgame
separately, plus the combination. Report final Big Points per game,
including unchanged games. Terminal values are conditional expectations,
not each game's sampled end score. Treat phase intervals as nominal,
especially if changes are rare.

```sh
bash research/oracle-v58/run_local_repair_games.sh
```

## Results

The strict policy changed **zero** choices in 4,096 paired games, in
either phase. A second frozen variant allowed a scratch in a reachable
number row, subtracting its exact dedicated-probability loss at two
Big Points and relaxing the source's remaining chance cap to 50%.
On 2,048 disjoint games it also changed **zero** choices, in either
phase. All paired deltas were therefore zero by identity; zero
distinct endpoints needed solving. There are no observed losses to
audit, and no evidence of improvement. The result is a lack of policy
coverage, not a proof that scratching is never valuable.

```sh
bash research/oracle-v58/run_local_repair_games.sh priced
```

As a diagnostic only, the previously observed Sixes 12 → Fours zero
position was declined: the dedicated-turn chance moved from 7.18%
to 1.33%, only about 0.12 Big Points of category value before the
bonus adjustment. In real play strong rolls found while pursuing
other rows can also be booked in Sixes, which this dedicated-turn
model ignores. A different approach would value optional allocation
after observing rolls, not reserve one fixed turn for every slot.
No new rule adopted and no app or PR edits.
