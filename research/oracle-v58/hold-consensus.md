# Two-panel agreement for a single midgame hold

Base 746322b9ede38c78990d57762ae1382b98e92d16. Before running, freeze two
selection panels A and B of four paired continuations each. Each ranks all
legal holds by its own mean. Select their common winner if they agree;
otherwise use v1. The budget-matched control ranks holds by the mean of all
eight draws. Ties prefer v1 if it shares the maximum, otherwise the first
maximizer in the common enumeration. No thresholds are tuned.

Take the first 48 eligible roots in consecutive streams from 3830000000:
one root per stream, the first v1 last reroll with 15–18 turns left.
For root offset i, start continuations at 3831000000 + 32i. Offsets 0–3 and
4–7 are the selection panels, and 8–23 are reserved for evaluation. All
holds at a root see the same continuation innovations. Enumerate every final
roll of the current turn with integer multiplicities, follow v1's final
scoring and continuation decisions, and solve the four-turn endpoint
exactly. Gains on evaluation are paired estimates relative to v1 over
16 continuations, with zero included for unchanged decisions. Nominal 95%
intervals use the standard error across the 48 independent roots.

Run from this directory:

```bash
bash run_hold_consensus.sh > /tmp/consensus.json
cmp /tmp/consensus.json hold-consensus-results.json
```

The runner includes fixtures for disagreement, agreement on an alternative
and ties. The result records each chosen hold (empty string means release
all dice) and its held-out gain. Wins and losses describe the signs of the
estimated gains per root. They depend on the evaluation sample.

All 48 attempted streams qualified. Consensus switched on 8/48 (16.7%),
with three positive and five negative evaluated gains. Its mean was -0.01311
BP per root (nominal 95% interval -0.03581 to +0.00959); the worst switch
was -0.49690 BP. Pooling switched on 28/48 (58.3%), with 14 positive and
14 negative gains. Its mean was -0.02891 (-0.07653 to +0.01872). The paired
consensus-minus-pooling estimate was +0.01580 (-0.02648 to +0.05807).
Consensus avoided many switches, but a benefit over v1 or pooling remains
unverified. This measures one eligible decision followed by v1 and a common
exact endpoint. Repeated deployment can reach different states.

Next: sample later states with five turns left, preselect disagreements
between v1 and a deeper lookahead challenger before examining exact values,
and rank both holds with exact current-roll integration and the four-turn
solver. Record disagreement prevalence as well as conditional gains so the
overall opportunity can be quantified.

The archived rows and split invariants can be checked with
`node hold-consensus-checks.mjs`. The previous label-noise runner and audit
also reproduced their archived labels and report byte-for-byte after the
sampling code was shared. Environment: Node.js 24.22.3, g++ 14.2.0.
