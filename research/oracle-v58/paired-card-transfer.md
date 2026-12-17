# Last-roll transfer of the frozen scorecard value

The preceding score-choice experiment fitted one after-score value function on
72 paired scoring roots. This pass freezes those coefficients and evaluates a
different decision: with one reroll left, should the player bank or hold a
different set of dice? Both arms use the same frozen V2 score policy at every
leaf, and otherwise use unchanged V1 stop/hold after the forced root action.

- Screen 96 opening and 96 midgame roots, selected by hash from separate fresh
  prefixes. At most one root per seed, no duplicate pre-action scorecards.
  Include all naturally reached one-reroll-left positions in eligible turns
  for selection, without filtering by dice pattern, score options or outcome.
  Phase-balanced positions are not a whole-game incidence estimate.
- Evaluate stop and every distinct proper held subset. For each reroll, use
  exact integer multiplicities over denominator 7776. Map each final roll to
  the frozen score action and its after-score card value. Probabilities are
  exact; the leaf predictor and its weighted decision values are estimates.
- Predefine a 0.05 BP decision margin. If the model proposes a change at or
  above that margin, select up to 16 per phase by hash before measuring outcomes.
- Label each selected change with 24 paired suffix paths using the same random
  streams for both root choices and the same frozen continuation. End both
  paths in the same exact pre-roll solver at seven turns left. Check one cold
  endpoint every seventh root. Summarize uncertainty between roots.
- This is a local switch audit and not a test of the deployed policy or its
  whole-game score. No change is adopted unless a fresh full-game comparison
  subsequently proves a reliable benefit.

Run after building the usual exact seven-turn boundary helper:
```sh
node research/oracle-v58/paired-card-transfer.mjs /path/to/exact-boundary-batch
```

## Results

All 26 triggered proposals were audited, totaling 1,149 boundary endpoints.

| Phase | Changes / screened | Mean predicted gain (BP/change) | Paired rollout gain (BP/change, nominal 95% interval) |
|---|---:|---:|---:|
| Opening | 10/96 | +0.089 | −0.090 [−0.266, +0.085] |
| Midgame | 16/96 | +0.179 | +0.087 [−0.055, +0.229] |
| Both | 26/192 | +0.144 | +0.019 [−0.095, +0.132] |

On all 192 screened positions (unchanged positions count as zero), the local
estimate is +0.003 BP/position [−0.013, +0.018]. Of the 26 proposals, 25 were
hold changes and only one was a stop change. Sixteen mean effects were
positive and ten negative. The sole stop proposal estimated a +0.604 BP
benefit from banking Choice 23 over holding three fives at seed 938001018;
the identical-futures rollout instead measured −0.570 BP, nominal
[−0.892, −0.249]. This is a downside example, not a population-wide test of
stop quality. An opening proposal to hold one five rather than one six
(seed 938001163) measured −0.603 BP [−1.101, −0.104]. Individual intervals are
not corrected for inspecting many roots.

**Decision:** do not change V1 holds or stops. A model fitted only on category
choices did not transfer reliably even with exact roll probabilities. Keep
the single scorecard function, but train and validate the compensation
between *different rolls* directly: form the exact weighted difference of
after-score feature vectors for two actions and fit it to fresh common-future
hold/stop labels, independent from these 26 audits. Keep the existing scoring
benchmark as a separate regression gate.
