# Partial certificates for eleven-turn scoring stops

Question: can we prove an optimal category when at least one ten-turn successor hit the solver cap? Reuse the locked 48 V1 stops (245 options) and archived exact outcomes at 25k cold, 100k cold and 250k shared. Earlier dice, holds and stop timing are fixed. No advice is based on a Monte Carlo estimate.

## Bounds

- **Structural upper:** fill every open slot with the maximum attainable raw score for that category. All scoring rules are monotone in the raw slot scores, including the total-small bonus. This lets incompatible best outcomes co-occur and is an optimistic bound, not a feasible strategy.
- **Stochastic upper:** for each raw score threshold, solve the optimal single-turn probability of reaching it via exact integer Bellman recursion over rolls and legal holds. These monotone survival probabilities define a dominating distribution, which is not generally realized by a single policy. Given any past history, the hypothetical score of an individual category in the next turn is stochastically dominated by this same one-turn distribution. Coupling sequentially via independent uniforms then bounds the sum of the best k among ten future turns, where k is that category's open slot count. Count best positive indicators for four-positive and per-Balut rules. For the bonus, dominate each future turn by its max score over the categories open at the start of the successor, convolve those ten one-turn envelopes, and clamp the resulting small-score total at the structural cap. Add these expected component bounds; no independence between categories is claimed or needed. All integer numerators are compared with denominator 7776^30.
- **Lower:** an existing restricted, feasible policy assigns each open slot a dedicated independent future turn, following a fixed per-category reroll policy. Its expected value is a lower bound. If a successor was fully solved replace both bounds with the exact value. A category is certified only if its lower bound is at least every rival's upper bound. Prefer V1 on a certified tie. A strictly better exact pair vs V1, when both solved, is recorded separately and isn't a global certificate.

## Results

| Archived budget | Originally fully solved | Additional certified from partial results | Strictly better exact pair on a partial stop |
|---|---:|---:|---:|
| 25k cold | 0 / 48 | 0 | 0 |
| 100k cold | 6 / 48 | 0 | 0 |
| 250k shared | 37 / 48 | 0 | 0 |

At 250k the strongest remaining rival's upper bound exceeded the best known lower by a median **4.074 BP**, versus **10.878 BP** for the structural bound; even the easiest unresolved stop still had a **3.067 BP** gap. Bound quality improved, but **no extra proven choices**: the six existing improvements in fully solved stops are unchanged. This cohort alone does not measure wider impact. Computation took about five seconds offline, which does not make the approach useful if it proves no additional choice.

Verified every available exact archived numerator at all three caps, one-category envelopes dominate the achievable dedicated policy on every threshold, and synthetic tie/closed/scratched cases. Reproduced all 48 full bound rows byte-identically; SHA-256 `aa887a81c932fac15dfb7c5ae0ea3c9ec5e672f33049370243d91b4f780dc824`. No app logic or policy adoption. A closer relaxation must share turn allocation among categories, or preserve exact partially computed states and concentrate exact search on competitive unresolved categories; stronger marginal bounds alone are not sufficient evidence to select a category.

```sh
node eleven-partial-certificates.mjs > bounds.jsonl
python3 eleven-partial-certificates-summary.py bounds.jsonl
```
