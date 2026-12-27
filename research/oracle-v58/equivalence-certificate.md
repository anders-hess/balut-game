# Certifying a scoring field at a fixed stop

The experiment couples Straight and Full House in a single exact relaxed problem. The outcome was zero certified choices among 32 natural stops. This measures proof coverage at known dice, conditional on the archived frozen field/hold/stop policy reaching the stop. Earlier stop and reroll choices remain outside the comparison.

## State reduction and proof

[Eilers, sections 2–3](https://arxiv.org/html/2611.06986v2) distinguishes information needed by future constraints from the history that produced it. Conditional independence justifies multiplying counts there. In Balut, the same future hand, its rerolls, and its single placement link otherwise separate rewards. Multiplying independent chances of completing two fields would not represent that game.

The native exact solver in oracle-v47/exact_reachable.cpp retains open counts by field, relevant sum deficits, filled-chain viability and progress toward the total-small bonus, accounting separately for earned points. Column permutations within a field preserve future BP. Permutations of independent fair dice can be merged with multinomial weights. Merging across field identities or discarding total-small progress in the full game changes future payoffs. Terminal reward is total Big Points including the possibly negative bonus.

For the relaxed pair only, retain (n,i,j): remaining turns and positive placements still needed for each live chain. Zero represents no remaining reward, with secured points booked outside this block. At every stop the player may pass, or take one positive matching field and decrement its count, paying 4 or 3 on completion. The recursion includes both optional rerolls and all distinct legal holds. A full-game policy can be followed in the relaxation by passing on other fields and emulating a killed chain by ignoring it. The relaxed optimal expected chain reward therefore upper-bounds that of every full-game policy. For every other reward use the pathwise ceiling obtained by filling empty slots with each field's maximum legal score. Monotonicity of all thresholds and the total-small bonus gives an upper bound on their sum. Separately maximizing the two chain rewards gives a looser comparator. No assumption of independence between fields enters the proof.

The lower endpoint is the exact total BP expectation of the repository's feasible schedule, reserving turns for individual fields and playing the dedicated reroll policy. Bounds apply to an optimal continuation including the exact last seven, even when the feasible schedule itself is suboptimal there. A candidate is certified only if its lower numerator reaches every rival's upper numerator; strict elimination requires strictly smaller upper value. Denominator per future turn is 7776 cubed, including padded unused dice. All comparisons use integers.

## Measurements

Fixed consecutive starts 951227000–015 at 24 turns and 951227100–115 at 16, one actual frozen-policy stop per game, all open fields including scratches. No sampling of future play.

|Turns|Stops|Legal actions|Strictly tighter upper|Mean tightening vs separate chains (BP/action)|Mean upper minus attainable lower (BP/action)|Actions eliminated|Certified stops|
|---:|---:|---:|---:|---:|---:|---:|---:|
|24|16|112|83|0.30468|27.69862|0|0|
|16|16|102|63|0.26053|19.00426|0|0|

All 512 category successors on the 128 archived exact-category-eight roots enclosed their exact-seven integer numerator. These archived values are a regression check. A separate constructed two-slot card tests actual certification: three positive Straights and one empty, a broken Full House chain with one empty, every other slot zero, and dice 1–2–3–4–5. Taking Straight guarantees exactly 2 total BP including the −2 bonus. Scratching Full House has upper bound −0.95562 BP. This strict certificate illustrates the test on a constructed position. It contributes nothing to the natural coverage counts.

The remaining width includes simultaneous maximum raw scores for other fields and a lower policy which cannot redirect good hands. A stronger specific relaxation would jointly price Balut, Choice and total-small progress, charging one shared turn per placement and using a conservative maximum raw increment for passes. Evaluate narrowing and strict eliminations on the same cards before any policy work. No measured whole-game gain.

## Replay

From repository root, run:

```sh
node research/oracle-v58/equivalence-certificate.mjs > /tmp/equivalence.json
gzip -dc research/oracle-v58/equivalence-certificate-results.json.gz | cmp - /tmp/equivalence.json
```

The output contains the integer endpoints and common denominator for every legal action and both witness actions. A fresh process reproduced it byte for byte.
