# Two-pair rerolls: can a reachable number threshold break the tie?

Frozen question: when the incumbent keeps just one pair on the last reroll and both 4–6 number rows are still viable, should the other pair be preferred when only its row can reach its Big Point threshold this turn? Require Full House to remain live. Compare paired outcomes against the frozen expanded scoring + bridge incumbent, changing only this action. This does not compare either pair to keeping both or stopping.

The two holds have identical hit-count distributions for their own face; the thresholds and scorecard continuation can break the symmetry. Enumerate all 216 equally weighted last throws for each hold; pair later random streams; solve the last seven rounds exactly. Endpoint checks compare shared-batch values to independent cold values. This is not exact from the earlier scorecards because the continuation before the last seven rounds is approximate and sampled. A quota sample cannot establish a full-game gain.

Seeds and screening: 927801000+ for natural incumbent boards; require two live number pairs, stratify by opening/midgame and whether the alternative can reach the threshold now while the incumbent cannot, up to three boards per stratum. Fit uses 12 paired continuations per board at 927901000+, control uses 48 disjoint at 928001000+, offsets of 1024 per root. Local promotion requires both fit and stringent control lower bound (mean − 3.1 SE) above +0.04 Big Points; this is a screening bar, not a simultaneous guarantee.

## Result

1,152 prefixes yielded 11 independent roots: opening 3 ordinary and 2 with pressure; midgame 3 and 3. There were 16,986 exact-seven endpoint queries and 124 matching cold checks. No alternative met the admission bar.

The pre-specified pressure switch was positive in only 2 of 5 control cases. Its quota-sample mean was −0.090 expected Big Points per switched position (opening −0.081; midgame −0.096), not a whole-game estimate. One middle-game 55→44 switch needed four fours instead of ten fives and lost −0.171 on the held-out paths (nominal 95% −0.316 to −0.026; not multiplicity-adjusted). The strongest fit candidate, opening 44→66 with neither threshold reachable, went from +0.657 in fit to −0.072 in control. No full-game test warranted and no change adopted.

A row crossing this turn is not the same as gaining those points relative to future play: the incumbent may still complete that row later, and the alternative changes other scoring opportunities. A next test can compare scoring into two already available number rows after rolling stops, rather than proposing a new pair-hold rule.
