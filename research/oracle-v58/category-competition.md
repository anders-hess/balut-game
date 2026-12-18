# Does one-hand competition improve early and middle field choices?

Locked protocol: reuse only 72 archived fit rows. On each successor card enumerate the 252 possible fair five-die hands with exact multiplicities. An opportunity is a positive score, and the feature is weighted by spare slots, pace needed for sum thresholds, or whether a filled-category chain remains intact. Compare the same baseline features and seven marginal opportunities with and without 21 pairwise joint opportunities. Ridge 0.25, fixed overrule margin +0.05 BP. This is a one-hand feature, not the probability of long-term success.

Natural control: 256 games from 945701000, six distinct cards per phase, alternating positive-score and zero alternatives compared with the incumbent's field. Highest v1-rated alternative of that type, excluding scores more than 0.4 BPIV below the frozen choice. Stratify by type, spread across fields by deterministic ranking. No suffix outcome is used to select the sample, train the model, or tune its gate. Use 24 common continuations from 945901000+ per root, with the same frozen policy and exact final seven. Compare incremental RMSE and the Big Points delivered by actual recommended switches. This is a small conditional panel; any gain would require a fresh paired whole-game test before adoption.

## Results

The 256 natural prefixes furnished 670 eligible opening and 1,230 midgame opportunities; report below is conditional on the 12 locked, diverse control cards, not the census or a full-game estimate. All 288 paired suffixes used exact seven-turn endpoints; cold and shared values agreed for the first endpoint of each card. All 72 archived fit rows had different scorecards and seeds from the controls.

| Phase | RMSE marginal → joint | Changed picks, both | Mean BP/card vs frozen, nominal 95% |
|---|---:|---:|---:|
| Opening | .452 → .449 | 1/6 | +.164 [−.157,+.485] |
| Midgame | .528 → .516 | 1/6 | −.088 [−.261,+.085] |
| All | .492 → .484 | 2/12 | +.038 [−.151,+.227] |

Both models recommended the same action on every board. Both suggested Fives instead of Fours: +.983 BP at 945701019 and −.529 BP at 945701102, conditional on their paired continuations. Neither changed any of the six zero-score alternatives. The feature lowered estimated contrast RMSE slightly without improving play. No adoption. Do not retry the same one-hand feature with arbitrary weights; a next test could value alternative futures through multi-turn category assignment rather than one-step overlap.

Reproduce: `bash run_category_competition.sh >/tmp/cc.json`; `cmp /tmp/cc.json category-competition-control-results.json`; `node category-competition.mjs /tmp/cc.json`. The fitted report reproduced byte-for-byte on the archived control outcomes.
