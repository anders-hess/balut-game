# Exact Big Point impact after a reroll

An exact whole-turn plan used to include numerical values only for the
first roll and optimal action IDs for later rolls. This opt-in prototype
exports the exact final value of each legal scoring successor one time.
After a reroll it can reconstruct any displayed choice: score now using
its successor value, or hold dice using exact multinomial weights for the
best scoring continuation on the last roll. Both paths use rational integer
arithmetic. The result is expected **final** Big Points and the difference
to the best legal choice, not points earned this turn. A changed scorecard
or turn invalidates the plan.

On 12 prescribed boards with eight turns left:

- All 291 first-roll values matched the ordinary exact solver.
- All 6,048 later roll positions matched the prior plan, including optimal
  ties, across 74,088 legal action entries. On 48 independent cold
  position queries, all 548 exact action numerators also matched.
- Median preparation was 0.845 s; the extra successor data was typically
  5.3 kB. A later exact report including formatting took about 0.53 ms
  after preparation versus 674 ms for a fresh native solve (cold)
  on the same spot checks. These are offline timings, not phone or
  browser measurements; this benchmark did not isolate preparation
  overhead versus the old plan.

On one later roll, keeping a single six gave 9.02 expected final Big Points;
keeping the four and six gave 8.99, or 0.03 behind. These are rounded for
display; the choice and gap calculations use unrounded exact values.

Run `bash run_eight_turn_impact_checks.sh`; verify the
[frozen output](eight-turn-impact-checks-results.json) with
`node eight-turn-impact-checks.mjs --frozen`. The ten existing action report
checks also pass. Next compare a smaller successor-only export against the
combined plan, with the same exact reports. No change to the live app.
