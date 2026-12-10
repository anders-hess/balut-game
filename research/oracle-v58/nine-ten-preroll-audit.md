# Prepare exact expected Big Point impact before the first roll

Build the whole current turn's recommendation table from its scorecard instead of its first rolled dice. The native solver exports only exact scoring-successor numerators. Its sentinel roll is discarded, and the 252 possible unordered rolls are expanded in research JS. At zero rerolls, each legal score is the saved exact successor value. At one and two rerolls, any hold is valued by the integer-weighted expectation of the best next-stage action; score-now values are scaled to the same denominator. Ranking, ties and gap-to-best use exact integers, for scores, scratches and every legal hold. If the scorecard changes, reject the old table, even when dice and turn number appear to match. A capped solve supplies no exact advice.

On 24 fresh V1 prefixes, compare preparation to a cold native call on the actual first roll, alternating measurement order. Require all cold first-roll numerators to match, then cold-check three additional dice/stage combinations on every third solved root. Validate that all 756 report combinations on each solved board include the legal action set and values within the independent bounds consumed by the report. Measure JS report computation after preparation (not rendering in a browser). Replayed availability at hypothetical pre-roll wait windows is a measure of offline coverage if that time is available, not an observed player wait or a speedup of the native solver. No live changes.

Reproduce with `bash run_nine_ten_preroll_audit.sh`; verify frozen measurements with `node nine-ten-preroll-audit.mjs --frozen`.

## Results

22 of 24 scorecards solved (all 12 at nine turns, 10 at ten). Both capped boards also capped in the cold benchmark. The 907 cold-checked action numerators matched exactly, and all 16,632 sampled table-stage reports passed the normal legal-action and mathematical-bound validation. After preparation, median average report cost per board was **0.443 ms** offline; the median serialized scored-successor payload was **5,731 bytes**, excluding scorecard and metadata.

| Horizon | Median preparation on solved boards | Median cold first roll | Ready after 1 s | After 2.5 s | After 5 s |
|---:|---:|---:|---:|---:|---:|
| 9 | 2.24 s | 2.28 s | 2/12 | 6/12 | 11/12 |
| 10 | 2.53 s | 2.77 s | 0/12 | 3/12 | 8/12 |

The payoff is that the calculation can finish before the dice roll and covers every possible roll throughout the turn, not that a cold request has become instant. It has not been tested with concurrent turns, actual player timing, browser scheduling or phone performance. Next test how much work can finish before the player needs it, without displaying stale or speculative exact values.
