# Opening: bank Full House or chase four/five of a kind?

At 22–28 turns remaining and one reroll left, restrict to a genuine triple plus pair and an unspoiled Full House row. Compare scoring Full House now against holding precisely the triple and releasing both pair dice. Use the first three distinct seeded prefixes where the frozen policy chooses each incumbent, with outcomes hidden during selection. This changes exactly one decision; after it, both paths use the same frozen policy and exact final seven turns.

For the reroll, enumeration of 36 ordered outcomes gives five results with a pair of the same non-triple face (another ordinary full house), ten with exactly one additional triple face (four of a kind), one with two (five of a kind), and twenty with none of those. These are exact dice probabilities, not final score probabilities; scoring opportunities depend on the scorecard and the continuation. Final Big Point differences are estimated on 32 screening and 96 fresh paired continuations per root. Local bar: screen above +0.04 and fresh mean minus 2.5 standard errors above +0.04; a local pass would still require further replication and a higher-level comparison.

Run `node research/oracle-v58/local-opening-full-house-stop.mjs /path/to/exact-boundary-batch` with the exact-seven integer build.

## Results

Six positions from 87 opening prefixes, three of each incumbent. 1,512 deduplicated exact endpoints across batches and 18 cold agreements.

- **Incumbent stops:** forcing the reroll gave −0.616, −0.229, and −0.169 expected Big Points. The first is negative even with the wider upper bound. The third was narrowly nominated in screening (+0.0401) but reversed on fresh continuations.
- **Incumbent rerolls:** forcing Full House gave −0.136, −0.220, and +0.134. The latter (5-2-5-5-2, t22, one Fives slot used with 20, three open Full House slots) was nominated in screening (+0.356) but has a fresh approximate 95% interval spanning zero and a wider lower bound of −0.399. It does not meet the local bar.

No new stop or reroll policy. To pursue the remaining interesting case, stratify fresh continuations by all 36 last-roll outcomes and weight each equally; use identical later rolls on both arms. That removes noise from estimated odds of important within-turn dice outcomes without claiming exact later strategy.
