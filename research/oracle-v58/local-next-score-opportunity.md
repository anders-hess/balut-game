# Does next-turn flexibility improve early scoring decisions?

At a stop, restrict the alternatives to legal positive scores. For each
one, score it on the board, then compute the expectation of the **v1
within-turn decision value** at the start of the next turn. All 252
opening-roll multisets are weighted by their actual probabilities; two
rerolls are optimized by the v1 backup. This lets the available categories
compete jointly for the next turn. It is not a two-turn exact game solver:
the underlying score labels are v1 heuristic increments.

Rank by current v1 Big Point impact estimate plus next-turn expected v1
value. Switch from the existing expanded scoring policy only if the
leader beats its estimate by more than 0.035 Big Points. The current
stop decision itself is fixed. The formula, weight 1, and margin are
specified before looking at suffix results. This is a fixed-policy probe;
the next-turn heuristic might overlap with effects already priced by v1.

The panel takes six fresh roots per opening/midgame × v1/expanded
agreement cell. Use 32 display and 64 disjoint check suffixes per root,
identical innovations between actions, identical expanded policy
after the root, and exact final seven turns. A root is the unit of
analysis, not each alternate score or each simulated path. This panel
overrepresents disagreements relative to ordinary games.

```sh
node research/oracle-v58/local-next-roll-control-checks.mjs
ORACLE_NEXT_SCORE_OPPORTUNITY=1 node research/oracle-v58/local-score-option-impact.mjs /path/to/exact-boundary-batch > next-score-opportunity.json
```

Use the exact-batch build described in `local-score-option-impact.md`.
Fresh root / suffix bases: 924901000 / 925001000.

## Held-out result

24 roots, 50 positive-score contrasts, 7,104 exact-tail endpoints (48
cold checks matched). The rule changed 10 decisions and 7 had negative
holdout point estimates. Root-average change versus the expanded baseline:
opening -0.0851 BP [-0.2073, +0.0371], midgame -0.0831 BP
[-0.1773, +0.0110], pooled -0.0841 BP [-0.1596, -0.0087].
Intervals are approximate and the panel is not representative of game
incidence. The worst switch replaced Choice 24 with Sixes 12:
predicted +0.1335 BP, measured -0.6430 on independent paths
[-0.9489, -0.3372]. The same screen's raw impact RMSE went from
0.559 to 0.525 BP, but the paired 32-path display did better (0.412 BP).
A better aggregate fit does not mean a better policy.

Reject the policy adjustment. No whole-game promotion or deployment.

All ten switches reverted to the original v1 score action on their respective boards. This did not discover a new alternative to the existing model.
