# Five turns left: exact hold disagreements

Base 0418fc2743502b1263abaf71d15a6ce2b5ac8686. Screened every seed in
3840000000–3840000255 (fixed before evaluation). Follow v1 until the
penultimate roll of the five-turn position. Include it only if v1 chooses
a final reroll. Exactly 229 of 256 qualified; 27 stopped earlier or at that
decision. No disagreement filter. Each seed contributes at most one position.

For each distinct legal hold h that releases at least one die, integrate
over all final rolls. For each roll r and available category c, score under
the game's column rules (zero for a failed category) and solve the resulting
four-turn state optimally. For fixed scoring use the leaf for v1's category.
For optimal scoring take the maximum leaf across categories *after observing
r*, before the expectation. In each case compare max_h Q(h) against Q(v1
hold) under that same scoring rule. Prefer the v1 hold on ties. Arithmetic
and strict comparisons use integers, with common denominator 7776^13.
Neither intervention changes whether v1 stops at the sampled decision.

| Measure | Fixed scoring | Optimal scoring |
|---|---:|---:|
| Strict improvement / 229 eligible | 54 (23.6%) | 64 (27.9%) |
| Strict improvement / 256 screened | 54 (21.1%) | 64 (25.0%) |
| Gain at least 0.01 / 0.10 / 0.25 BP | 47 / 6 / 2 | 51 / 9 / 0 |
| Mean gain per eligible position | 0.01843 | 0.01437 |
| Nominal 95% interval across seeds | [0.00706, 0.02980] | [0.00966, 0.01907] |
| Mean assigning zero to ineligible prefixes | 0.01649 | 0.01285 |
| Maximum gain | 0.93614 | 0.24156 |

These values measure the one-decision opportunity among v1 prefixes with a
shared optimal tail. The chosen position values are exact; frequencies and
means across seeds are sample estimates. They do not establish whole-game
performance or an earlier-phase policy.

49 positions had a strict hold improvement under both rules, 5 only with v1
scoring and 15 only with optimal scoring. At the unchanged v1 hold, optimizing
the category alone gained 0.07542 BP on average. With fixed scoring the best
improving hold kept additional dice in 24 cases, released more in 9, and
exchanged dice in 21. With optimal scoring the counts were 32, 8 and 24.
These classify the selected maximizing representative when alternatives tie.

Two large fixed-scoring gains occurred with only straight and choice open.
At seed 3840000192 (11245), replacing 1245 with 45 gained 0.93614 BP; at
3840000181 (12335), replacing 1235 with 5 gained 0.87162. In both positions
the original v1 hold was optimal once the category was chosen optimally.
A persistent disagreement occurred at 3840000175 (23366): replacing 236
with the pair 66 gained 0.19429 under fixed scoring and 0.24156 under
optimal scoring. The result supports checking category choice alongside
last-roll holds before learning a rule from superficially similar dice.

## Checks and reproduction

From this directory with Node 24 and GNU g++ 14:

```bash
bash run_exact_five_holds.sh > /tmp/exact-five.json
gzip -dc exact-five-results.json.gz | cmp - /tmp/exact-five.json
node exact-five-summary.mjs | cmp - exact-five-summary.json
node exact-five-screen-check.mjs
```

The runner cross-checks every roll multiplicity against ordered enumeration
for 1–5 dice. A separate prefix loop verifies exactly which seeds qualified.
For the first eligible root (3840000000, 23366, v1 holds 3366), ordered
outcomes with the deployed scorer and cold solver give the identical integer
fixed baseline as the multiset integration and shared solver: 11.58197388625
BP. Both checks share game scoring and the underlying four-turn solver. The
archive stores winners, absolute baselines and exact gain numerators per root.
