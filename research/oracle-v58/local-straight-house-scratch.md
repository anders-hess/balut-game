# Scratch placement: Straight versus Full House

The adviser already stops and takes zero in one of these categories, both are open, and the hand cannot score in either. Hold the hand, stopping rule and immediate points fixed. The contrast is solely the location of one scratch. Unlike a general scratch search, stratify by whether each category's completion bonus is still possible or has already been lost to a zero. The scratches can still affect later scoring flexibility or Small Points, even if a bonus is already impossible.

Scan 1,536 disjoint frozen game prefixes. Opening means 22–28 rounds left; middle means 12–21. Count all qualifying occurrences, choose up to three per phase and broken/clean group by a frozen seed/turn hash, one scorecard per game. A game can contribute to multiple incidence groups. No selection by measured gain.

Compare rival minus incumbent on 64 paired, disjoint future streams per root. Every action here gives exactly zero now. The common continuation uses the frozen research adviser and exact integer final seven turns on both paths. 670 distinct boundary states summed per root; 12 cold parity checks. Full-game impacts and early/middle expected values are not exact or certified. Independent future streams do not make a balanced panel representative of games.

| Group | Positions | Distinct games |
|---|---:|---:|
| middle-both-clean | 248 | 248 |
| middle-incumbent-broken | 104 | 83 |

| Seed | Group | Turns | Switch | Expected Big Points change | Approx. 95% |
|---|---|---:|---|---:|---:|
| 932901430 | middle-both-clean | 12 | straight → fullHouse | -2.66018 | -2.85933, -2.46102 |
| 932902474 | middle-both-clean | 12 | straight → fullHouse | -2.88315 | -3.06956, -2.69674 |
| 932901477 | middle-both-clean | 14 | straight → fullHouse | -3.19371 | -3.42454, -2.96287 |
| 932901510 | middle-incumbent-broken | 12 | straight → fullHouse | -2.92658 | -3.12504, -2.72813 |
| 932901176 | middle-incumbent-broken | 12 | straight → fullHouse | -2.85628 | -3.07027, -2.64229 |
| 932902144 | middle-incumbent-broken | 12 | straight → fullHouse | -2.66539 | -2.88540, -2.44539 |

All six selected cards had three positive Full House scores and only one open Full House cell. Scratching it immediately destroys eligibility for the 3-point completion bonus. The observed -2.66 to -3.19 BP is consistent with that mechanism but is not exactly the foregone bonus; follow-on play and the Straight row can also change. No qualifying opening position or Full House incumbent occurred, so the result does not cover those situations or earlier choices with more open Full House cells.

0 positive and 6 negative nominal intervals exclude zero; these are descriptive and not corrected for multiple tests. No rule admitted; any nomination needs a separate untouched test and, if robust, whole-game validation.

Run: `node local-straight-house-scratch.mjs /path/to/exact-boundary-batch > local-straight-house-scratch.json`.
