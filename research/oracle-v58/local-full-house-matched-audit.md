# The largest Full House trajectory loss does not replicate as an action loss

The previous 4,096-game test found a trajectory gap of −7.578 Big Points at seed 930105094 shared by all three Full House variants. That compares two realized prefixes with exact seven-turn continuations; it is not the expected impact of the decision from turn 20.

Replay the frozen v2 prefix. At that root and seven matched controls, force either Fours12 or Full House and continue with frozen v2, then the common exact-seven solver. Controls are the nearest eligible Fours12/Full House positions at the same turn in the previous 4,096 prefixes, matched by immediately reaching the number threshold, gap, unfilled slots in both rows, Full House score and remaining rolls. No control was selected by its outcome. Use 384 fresh paired continuations per root (family 930201000, disjoint blocks); 6,115 deduplicated exact endpoints and 16 cold checks.

- Target: [4,2,4,2,4], no rerolls, 12 points short of Fours with one slot left and two open Full House slots. Fresh estimate for switching to Full House16: **+0.152** Big Points, approximate 95% interval **[−0.023, +0.327]**. The previously observed extreme downside was not reproduced as an expected loss.
- Seven matched control estimates: **+0.308, +0.061, +0.301, +0.630, +0.073, +0.546, +0.198**. Four cleared a conservative 2.5 standard-error lower bound of +0.04. Only two controls match the target's slot counts, immediate threshold and remaining rolls, so the set should not be treated as representative.
- No new policy admitted. This case is distinct from the earlier reproduced downside when using the last Full House slot and not immediately closing Fours. Taken together, the audits support estimating individual continuation values rather than using either raw trajectory minima or a single categorical gate.

Run `node research/oracle-v58/local-full-house-matched-audit.mjs /path/to/exact-boundary-batch` with the exact-seven integer build. Exact values are used only at the boundary, not claimed for the turn-20 roots.
