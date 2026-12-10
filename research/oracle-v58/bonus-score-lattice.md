# Lossless small-total bonus lattice

Let `g = gcd(50, gcd of the score increments for open categories)`.
The small-point bonus boundaries are all multiples of 50. For any
possible addition `s` while those categories are open, `s` is a
multiple of `g`, so rounding the current total `t` down to a
multiple of `g` leaves `bonus(t+s)` unchanged. The same holds for
`bonus(t)`; the Bellman edge increment is therefore unchanged.
When a category closes, the new divisor is a multiple of the old
one, so repeated rounding is equivalent to rounding directly to
the new divisor. This also applies after reduction modulo 50 past
450. Accrued points and category-specific progress stay separate.
All 252 dice histograms in the native initialization check that
the scores are divisible by the declared category divisors.
This option preserves root category IDs and does not change
legal action sets, default builds, or any app code.

## Measurements

- Same 55 exact action numerators and denominators on three
  archived reachable positions with 14 turns left, one per reroll
  stage. The combined count fell from 6,066,508 to 6,007,233
  computed states (0.98% fewer). Summed solver time was 217.6 s
  versus 208.3 s (4.3% lower), with alternating run order and six
  paired jobs sharing a machine. This is a small timing sample.
- At 15 turns, neither build solved any of three positions.
  The reference had two state caps and one timeout; the lattice
  had one state cap and two timeouts (3 million states, 120 s).
  No practical exact coverage extension or stable speed gain
  established. Keep the quotient opt-in.
- Independent JavaScript checks matched all 278 lattice-focused
  action values (including an open-category divisor change and
  recurring bonus thresholds), plus the existing 170 checks.

To reproduce:

```sh
bash research/oracle-v58/run_bonus_score_lattice.sh
node research/oracle-v58/bonus-score-lattice.mjs --frozen
```

A stronger possible quotient is to unite totals with the same
bonus response over every attainable future sum, rather than only
totals in the same divisor interval. The above data by itself
does not justify increasing the state cap or changing production.
