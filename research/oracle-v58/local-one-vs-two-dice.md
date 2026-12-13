# Last reroll: one die versus two

Earlier screens either compared stopping with rerolling or changed which
single die to release. This one changes the number released. On a
natural V1 prefix with one roll remaining, retain the exact V1 action
as reference. Compare it with the best hold that releases the other
number (one if V1 releases two, two if V1 releases one), ranking those
holds by V1's mean final-roll score value. Keep the first qualifying
position per seed, eight roots in each direction and phase (22–24 turns
and 15–18 turns remaining), with disjoint seed streams.

Enumerate six or 36 equally likely ordered faces, then use the same
score-after-roll and future policy (V1 with the frozen simple Choice
gate) through the shared exact seven-turn boundary. A one-die path sums
its six exact terminal numerators and gets weight six; a two-die path
sums its 36 with weight one. Thus both divide by the same denominator.
Only the faces in this turn and the last seven turns are exact:
intervening future play remains estimated. Deduplicate identical
endpoint scorecards, fail closed on missing exact values, and
independently cold-check up to two endpoints per root.

A discovery screen selects a switch only when its estimated gain on
eight paths is at least +0.10 final BP. Sixteen disjoint paired paths
estimate the selected or forced effect. Cohorts are intentionally
balanced and conditional, so their frequencies and effects must not be
combined into whole-game effects. Even a promising root must yield a
rule independent of the suffix panels, and beat V1 in fresh whole games.

```sh
bash research/oracle-v58/run_local_one_vs_two_dice.sh
```

| Phase | V1 → alternative | Selected | Forced Δ final BP/root | Nominal 95% interval |
|---|---|---:|---:|---:|
| Opening | 1 → 2 | 1/8 | −0.260 | −0.466 to −0.054 |
| Opening | 2 → 1 | 0/8 | −0.091 | −0.112 to −0.070 |
| Midgame | 1 → 2 | 0/8 | −0.359 | −0.698 to −0.021 |
| Midgame | 2 → 1 | 0/8 | −0.071 | −0.088 to −0.053 |

The only discovery nomination (yes on 1/32 balanced roots) was +0.239
in selection and **−0.143** BP on holdout. Its opening cohort's gated
mean was −0.018 over eight roots including declines; the three other
gated means were zero. There was another positive holdout mean (+0.252)
not picked by selection. Overall 31/32 forced alternatives had negative
holdout means; the worst was −1.518 BP on a midgame one-to-two switch.
Neither direction is a candidate. These are small-sample screens, not
claims about all holds or overall V2 performance.

6,095 unique exact endpoint queries within roots and 64 cold checks,
with no fallback. A separate replay of all 1,344 ordered
root/action/roll cases confirmed that the scoring choice is identical
with physical-index reroll order and the concatenated dice used here.

```sh
node research/oracle-v58/test_local_one_vs_two_dice.mjs
```

No changes to the candidate Choice gate or app. A distinct decision to
investigate next is deliberate scratching versus taking a marginal
positive score: estimate the opportunity cost of losing each slot
under a shared continuation rather than changing reroll size again.
