# Frozen last-reroll transfer at eight turns

Base b5fa820aa11f0a1fbc9ceeea9968e48f620cf4a4. Fixed 64 fresh game seeds, 4100000000 through 4100000063 inclusive, before measuring. Follow the v1 path from the empty scorecard. A root qualifies only when v1 chooses a reroll with eight turns and one reroll left. No replacements or selection by disagreement.

Load the five-turn model coefficients from the archived JSON and use its original features, scaling, candidate order, argmax and +0.05 BP margin. Also apply the archived simple control with its own +0.10 margin. A model estimates the value of scored cards to choose a hold; its internal scoring decisions are never used for the reference calculation.

At each root construct every distinct legal scored successor reachable after the last roll. Solve each before-roll card optimally for seven turns. For each final dice multiset maximize over legal categories, then integrate over the exact multiset counts for each legal hold rerolling at least one die. The denominator for a scored card is 7776^21; the hold denominator is 7776^22. Regret uses the best legal reroll at this decision. The primary paired gain includes exact zero for identical holds. The shared batch uses the existing 100,000-state budget per card and requires an exact integer answer throughout. At the first eligible seed an independent ordered-draw enumeration and a cold solve of each successor card must reproduce every hold numerator. Both use the same integer tail engine.

Run from the repo root:

```sh
bash research/oracle-v58/run_eight_transfer.sh > /tmp/eight.json
cmp /tmp/eight.json research/oracle-v58/eight-transfer-results.json
python3 research/oracle-v58/distill-hold-summary.py /tmp/eight.json
```

## Results

54 eligible roots, 10 ineligible games, zero unresolved contrasts. Every legal reroll was valued at every eligible root. First root 4100000000 passed the cold and ordered-draw check at denominator 7776^22. Six-turn compatibility replay matched its archived fixture byte for byte.

| Policy | Mean regret (BP) | Mean gain vs v1 (nominal paired 95% t interval) | Changes | Gains / losses | Best / worst change |
|---|---:|---:|---:|---:|---:|
| v1 | 0.012245 | 0 | 0 | — | — |
| Simple control | 0.025456 | −0.013210 [−0.025321, −0.001100] | 11 | 2 / 9 | +0.068226 / −0.203485 |
| Slot/category | 0.010008 | +0.002237 [−0.005405, +0.009880] | 8 | 5 / 3 | +0.120402 / −0.095138 |

Slot/category minus simple: +0.015448 [+0.003620,+0.027276]. The primary model left 46 holds unchanged. Its best change on seed 4100000002 kept a five with three sixes, the exact best hold. Its worst change on 4100000005 replaced the exact best 1,2,3,5 with a pair of fives. Individual values are exact; the intervals describe variation across game seeds. Eight changes provide limited evidence about transfer. The interval vs v1 includes both a loss and a gain; separate seed cohorts at six and eight turns do not identify a sharp horizon boundary. Keep the exact optimum wherever available. This pilot does not establish midgame or whole-game improvement.
