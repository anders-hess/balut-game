# Where should the frozen Choice recommendation yield to Sixes?

The previous isolated test found that allowing a Sixes-to-Choice switch helps in both phases. Here, use 3,072 fresh frozen-model prefixes (934301000 onward) to find the **first** such opportunity per phase, then hash-sample up to four independent games per phase and stratum before evaluating any payoff. No Choice-25 candidate or other new rule is inserted.

For each row, the maximum remaining score is 30 per slot. If current points plus that ceiling cannot reach 100 for Choice or 78 for Sixes, the threshold is impossible. The reverse is only optimistic reachability for that row in isolation, not a probability or joint guarantee. Stratify by whether the action immediately banks a bonus that the other action does not (priority), then by which action makes its own still-reachable threshold impossible.

Force one score now, then resume the same frozen policy in both arms. Use 96 fresh paired futures per selected state, analytically exact final seven turns, and 5,555 deduplicated endpoints with 89 independent cold checks. A positive delta means Sixes beats Choice. Per-position intervals are nominal and unadjusted; the stratified sample is not a full-game policy evaluation.

| First opportunity regime | Opening count | Middle count |
|---|---:|---:|
| Neither action newly prevents a threshold, neither alone banks | 795 | 942 |
| Sixes newly prevents its own threshold, neither alone banks | 17 | 159 |
| Choice newly prevents its own threshold, neither alone banks | 0 | 8 |
| Either action newly prevents its own threshold, neither alone banks | 0 | 1 |
| Only Sixes immediately banks its bonus | 1 | 21 |
| Only Choice immediately banks its bonus | 0 | 9 |
| Total (of 3,072 prefix games per phase) | 813 | 1,140 |

Both phases appeared in 243 of the games. In 30 sampled roots, no opening root clearly favored reverting to Sixes. In the middle, four did at nominal 95%, including two where Choice banks +2 immediately but Sixes produced a higher estimated final value: 934303600, 29 vs 24, +0.854 BP [0.506, 1.201]; 934301114, 25 vs 24, +1.008 [0.638, 1.379]. The other two sampled Choice-banking roots were inconclusive. The other positive roots were one Choice-kills state and the single both-kill state. Twenty-one of 30 point estimates were negative; this is not a mandate to replace Choice. In particular, banking a bonus now is not always preferable to preserving the number row's options, and optimistic reachability alone does not determine the action.

No policy adopted. Next, independently replay the non-25 bank counterexample and match new roots on scorecard structure (one Choice slot with enough points to close, high Sixes score, neither Sixes closure nor impossibility), allowing the other rows to vary. Separately test whether Choice has good odds of reaching its last-slot target later under a dedicated turn, distinguishing exact isolated-turn odds from estimated game value. Only a frequent, independently replicated condition merits a new full-game policy arm.

Run: `node local-sixes-choice-slack.mjs /path/to/exact-boundary-batch > local-sixes-choice-slack.json`. Research only.
