# Does the frozen hold approximation help before the exact seven-turn solver?

This is a fixed-policy paired test, not a rollout-speed experiment. Both arms use the v1 policy for the common start of each of 128 games (seed block 4258761000–4258761127), and optimally play the final seven turns starting before the first roll. The candidate is the published 31-feature five-turn fit and +0.05 BP gate from exact hold distillation. No fit or threshold changes. At first roll, stop decisions and all scoring decisions on the two preceding turns, both arms still use v1. The approximate hold only applies with one reroll remaining, conditional on v1 choosing to reroll, and must not displace a known exact recommendation.

* **One decision with eight turns left (primary):** average over every possible last reroll for each arm, respecting multiplicities, follow v1's category choice after each outcome, and then evaluate the exact seven-turn successor. This differs from earlier eight-turn audits, which picked the exact category too. All 128 starts are included, with zero gain when unavailable or unchanged. Primary paired differences are exact numerators over 7776^22.
* **Two-turn window (secondary):** same actual dice innovations with nine and eight turns left, and exact final seven-turn expected value for each resulting scorecard. The window retains reroll noise for both turns and includes changes in later v1 decisions induced by different earlier dice and scorecards. The zero-difference pairs defined by identical scorecards do not call the exact tail. No change during the seven-turn tail. Secondary differences also use denominator 7776^22 (seven-turn numerators multiplied by 7776).

| Contrast | Games | Mean BP gain vs v1 prefix + common exact tail | Nominal paired 95% interval | Better / worse |
|---|---:|---:|---:|---:|
| Eight-turn single decision, all games | 128 | −0.00261 | [−0.00840, +0.00318] | 9 / 7 |
| Eight-turn single decision, conditional on eligibility | 108 | −0.00309 | [−0.00997, +0.00378] | 9 / 7 |
| Nine/eight-turn window, all games | 128 | −0.01892 | [−0.05865, +0.02080] | 5 / 5 |

The one-decision fit switched 16 times. Largest gain +0.16025 BP (seed 4258761011); largest loss −0.21332 BP (4258761059). The window switched on 27 games: 13 at nine turns, 16 at eight, two at both. Ten games reached different final-seven scorecards. The largest gains/losses were +0.88815 (4258761086) and −1.47905 (4258761012); these window extremes use one realized dice stream, not exact decision regret. No tail query failed.

These data do not support adopting the frozen approximation in either scope. A small positive conditional effect under optimal scoring on another set of cards is not proof of an improvement when integrated with v1 scoring. To separate scoring-policy effects from sampling variation, evaluate both scoring continuations on the **same** fresh prefixes, rather than retuning on this cohort. No change to the live app.

## Replay

```sh
bash research/oracle-v58/run_frozen_hold_whole_seven.sh > /tmp/frozen-seven.jsonl
cmp /tmp/frozen-seven.jsonl research/oracle-v58/frozen-hold-whole-seven-results.jsonl
```

The runner recomputes 54 previously published frozen decisions before evaluating the new games. In each shard with a switch, it verifies the first switched row with cold seven-turn solves and independent ordered enumeration of all replacement dice, including 6^|hold| normalization. The nominal intervals above use paired t intervals across game seeds; per-seed exact differences are included for independent reanalysis.
