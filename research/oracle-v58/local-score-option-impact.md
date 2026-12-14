# Measuring expected Big Point impact for each scoring option

Prototype the measurement behind a per-option Big Point display for Oracle v2.
When v1 already chooses to score, take every legal open category (including
zero entries), force that category, and compare final expected Big Points
relative to the scoring action recommended by the expanded research model.
This compares **scoring choices at the same stop**, not whether to stop or
how to hold/reroll. No changes to the scoring policy itself or to the live UI.

Use 24 new positions from matched game prefixes, stratified across opening/
midgame and whether the expanded scoring policy changes v1's choice (six
per cell). Require two or more positive scoring options, but value every
legal zero as well. This sampling probes contested decisions and does not
estimate rates for all gameplay.

For each choice, use the same future dice across the alternatives, freeze
the expanded scoring continuation, and solve the final seven turns exactly
conditional on each resulting card. Average the exact endpoints across
sampled intermediate play; earlier-turn estimates are **not exact**, and
attribution is conditional on the specified continuation. Store estimated
absolute final Big Points and paired differences from the recommendation
anchor. The first 32 future paths form the display panel; an independent 64
form the check. Show a directional gap only when the approximate paired
interval excludes zero; otherwise treat the comparison as unresolved,
not an exact tie. Intervals are per comparison, not simultaneous guarantees.

Compare the displayed differences to the check panel and to the relative
BPIV proxy from v1. The check panel also has sampling noise; this is a
comparison against independent measurements, not known optimal game values.
The scoring recommendation is frozen regardless of the display panel.

```sh
# Compile the integer boundary solver as in local-score-aware-hold.md.
node local-score-option-impact.mjs /tmp/oracle-exact
```

## Results

| Phase | Checks against recommendation | Directional in 32-path panel | Same sign in fresh panel | Fresh interval also excludes 0 | Gap error vs fresh panel: v1 proxy → paired estimate |
|---|---:|---:|---:|---:|---:|
| Opening | 72 | 44 | 44 | 40 | 0.445 → 0.389 BP RMSE |
| Midgame | 69 | 56 | 56 | 52 | 0.590 → 0.344 BP RMSE |

The test covered 165 legal score options on 24 boards, 15,840 exact boundary
values and 48 separate cold checks. Of the 51 alternate **positive** scores,
31 were directional under the display gate; all 31 had a same-sign fresh
point estimate and 27 remained resolved. No directional comparison was
resolved in the opposite direction. These small, stratified, correlated
samples do not establish population calibration or guarantee that all
shown deltas are correct.

Example, with 23 turns left: Choice 23 is the recommendation; scoring Sixes
12 instead was estimated to cost 0.52 final BP [0.09, 0.96] on the display
panel, and 0.29 on the independent check. At 25 turns left in another case,
Choice 23 versus Sixes 12 was unresolved; do not pretend two decimals
settle it. On the six deliberately selected scoring substitutions per phase,
the fresh conditional mean advantage over v1 was +0.172 [−0.063, +0.408] in
the opening and +0.168 [+0.032, +0.305] in the middle; neither number should
be read as points per full game.

Carry forward the measurement, not a new game policy. Before showing early or
midgame numbers in the app, validate adaptive precision and runtime on a
broader board sample. Separately test reporting for hold and stop options;
this experiment did not evaluate them.
