# Paired continuation values for the same scorecard

This is a fixed-policy calibration pilot, not a rollout of a new hold, stop or
scoring policy. It asks which scoring action leaves the better scorecard on the
same hand. Unlike the prior hold sweep, it does not target a particular dice
pattern. The last seven turns use the same exact pre-roll value in both arms.

## Design

- Play 512 fresh prefixes with the frozen scoring model and V1 stop/hold.
  Record real bank decisions with 12–27 turns left. Split by prefix seed
  before selecting positions. Use at most one position per prefix seed and
  exclude duplicate pre-action scorecards after canonicalizing cell order.
- In each phase (opening 22–27; middle 12–21), select 12 fit and eight held-out
  positions for each of three contrasts: V1 Sixes versus frozen Choice, other
  positive score versus positive score, and V1 positive score versus a scratch
  within 0.40 legacy BPIV. The contrast mix is deliberately balanced, not an
  estimate of whole-game frequency. The alternative is chosen before looking
  at suffix values.
- Force each action and replay 40 identical future innovations through the
  same frozen continuation. The early/midgame suffix is Monte Carlo; the
  final seven-turn value is exact given the reached scorecard. Every 11th
  root cross-checks one exact table entry with a cold query.
- Compare legacy BPIV and its previous flat +0.15 Sixes-to-Choice correction
  with two ridge fits on paired value differences: a single scorecard function
  whose output is differenced, and a residual fit on top of the flat heuristic.
  The latter is a diagnostic: retaining the directional legacy adjustment
  does not make it a standalone scorecard value function. The regularizer and
  features are fixed before evaluating the held-out roots.
- Treat scorecards, not the 40 correlated outcomes within a card, as the
  sampling units for comparison. Squared-error differences use the same
  noisy reference in each arm. Policy lift when choosing a score at these
  positions is local, not lift per completed game.

Run from repository root with the usual exact seven-turn batch helper:
```sh
node research/oracle-v58/paired-card-value.mjs /path/to/exact-boundary-batch > paired-card-value.json
```

## Held-out result

120 natural roots: 72 fit and 48 held out, 24 held-out per phase. Scoring
rollouts queried 9,449 seven-turn endpoints after within-root deduplication.
The average standard error of one held-out reference is 0.211 BP, so
single-position uncertainty is material.

| Method | RMSE versus paired reference (BP) | Local gain vs V1 (BP/root) | Change vs frozen V2 score policy (paired 95% interval) |
|---|---:|---:|---:|
| Unchanged V1 | 0.456 | 0.000 | — |
| Legacy + flat 0.15 on Sixes→Choice | 0.414 | +0.053 | −0.028 [−0.057, +0.001] |
| Residual fit on legacy + flat | 0.305 | +0.075 | −0.006 [−0.027, +0.016] |
| One shared after-score value | 0.379 | +0.072 | −0.008 [−0.038, +0.021] |
| Frozen V2 scoring | — | +0.081 | — |

The residual reduced squared error against the flat correction by 0.078 BP²
[+0.008, +0.148] overall (opening +0.121 [−0.007,+0.248]; midgame +0.036
[−0.021,+0.092]). The standalone value reduced it by 0.028 BP²
[−0.021,+0.077], directionally in both phases. Neither improved the score
policy over frozen V2. The residual also nominated a midgame scratch in seed
937801411 (12 turns left, 5-5-5-4-6) whose estimate was −0.147 BP
[−0.294, −0.0004] relative to scoring Fives 15. This is a nominal single-root
interval, not adjusted for inspecting multiple roots.

**Decision:** keep frozen scoring, stop and holds unchanged. This pilot is
evidence that paired card labels carry useful signal, not that any model should
be deployed. Next, freeze this model and evaluate category-conditioned
calibration and score/hold/stop transfer on entirely fresh, less deliberately
balanced scorecards. For any proposed hold/stop change, enumerate all legal
current-turn outcomes exactly and validate the cross-hand successor values
with common-innovation rollouts before testing paired whole games. Train or
calibrate on separate data; do not tune thresholds on these 48 cards.

To reproduce the fits without re-solving the tails:
```sh
cd research/oracle-v58
node paired-card-value.mjs --refit paired-card-value-results.json paired-card-value-train.json paired-card-value-test.json
```
The archived per-path differences are rounded to 10 decimals; fitted
coefficients and all held-out predictions reproduce exactly.
