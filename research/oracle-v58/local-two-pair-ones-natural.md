# Does dropping the ones help in unseen natural midgame hands?

Scan 8,192 new frozen-policy prefixes starting at 935901000. With 12–21 turns remaining, one reroll, the last open unspoiled Full House slot and V1 holding both pairs, count natural two-pair hands made of sixes and either ones or threes. Sample eight ones games and four threes games using a fixed hash on the first qualifying root of each game, without choosing by outcomes. The threes cohort is an unmatched comparison, unlike the controlled same-card face substitution.

Force holding just sixes or holding both pairs, then use frozen V2 scoring and continuation in either arm. Average the exact 216 versus six ordered reroll outcomes, coalescing identical scored boards. Use 48 new paired future paths per root from 936001000, with the same exact last seven turns. Checked 9,877 deduplicated endpoints with 143 cold matches.

| Low pair | Natural positions (games) | Sample | Mean gain from dropping low pair | Approx. 95% across sampled roots |
|---|---:|---:|---:|---:|
| Ones | 65 (65) | 8 | +0.0437 BP | +0.0108, +0.0766 |
| Threes | 182 (180) | 4 | +0.0384 BP | +0.0095, +0.0672 |

Intervals are small-sample t-intervals across the root estimates, not intervals from treating all future paths as independent roots. Seven of eight ones roots had positive point estimates, four nominally clear at the individual-root level; one was slightly negative and uncertain. All four threes point estimates were positive but uncertain individually. The unmatched cohorts do not establish that the rule should depend on face alone. The same-card synthetic result about the value of threes versus ones has a different estimand.

This supports testing, not adopting, a narrow policy that drops just the ones in this pre-specified state. Test on independent whole games against unchanged frozen V2 using the common exact tail and report incidence and downside. Do not expand to threes or other phases from these results. No app or PR edits.

Run: `node local-two-pair-ones-natural.mjs /path/to/exact-boundary-batch > local-two-pair-ones-natural.json`.
