# Selective causal rollout advice

Base b470cde3aeaf7e2a64dc7072bf174baf6ab40d66. Frozen before blind
evaluation: two independent panels A/B of eight causal continuations each.
Each selects its highest mean positive scoring category, preferring v1 on
a tie for best, otherwise enumeration order. Override only if the same
alternative wins both panels and its paired gain over v1 is at least
0.25 final BP in *each*. The control pools the identical 16 draws and
applies the same 0.25 BP threshold. This is a fixed effect-size buffer,
not a calibrated confidence probability. No fitting or threshold search.

First v1 positive scoring decision with a second positive option, 15–18
turns remaining. Development uses 16 consecutive seeds from 3900000000,
blind evaluation 160 from 3901000000. For root offset i reserve 64 seeds
from 3910000000 (development) or 3911000000 (blind) plus 64i. Draws 0–7
and 8–15 select. Draws 16–39 are untouched matched evaluation streams.
All actions at a given root share innovations. Continue with v1 except at
its five-turn stopping decision, where the best legal category is computed
exactly from the optimal four-turn boundary. That category and the tail are
optimal conditional on their states; earlier holds/stops use v1. Each root
is one observation; assign zero gain when ineligible or unchanged. Gains,
losses and extrema in midgame are estimates over the 24 evaluation draws.

Independent five-turn control: 256 streams starting at 3902000000, panel
seeds from 3912000000 on the same stride. At v1's stopping roll rank only
positive candidates if v1 also scores positively. To test the estimator
before reading the oracle, both panels simulate v1 to terminal scores.
Then measure gains and regret with exact values for every legal successor,
including scratches. Count strictly harmful recommendations as false
positives. Exact ties are neither wins nor losses. All-position accuracy
and regret include fallback decisions. No estimate overrides proven play.

Pass only if both paired nominal 95% lower bounds in midgame (consensus vs
v1 and vs pooling) exceed zero and consensus has fewer strictly harmful
switches than pooling in the exact control. Intervals are across independent
root seeds, not across all nested rolls. Compare losses, wins and gains per
screened root as well as per switch; abstention alone cannot pass the gate.

Reproduce from this directory:
```bash
bash run_score_consensus.sh > /tmp/score-consensus.json
cmp /tmp/score-consensus.json score-consensus-results.json
```

## Results and decision

All 160 blind midgame streams qualified. Consensus switched on 14 (8.75%),
13 estimated wins and one loss; positive sum +7.189 BP, negative sum -0.142.
Pooling switched on 29 (18.13%), 23 wins and 6 losses; +11.919 and -2.631
respectively. Mean gain per switch was +0.503 vs +0.320; across all roots
it was +0.0440 [0.0156,0.0725] vs +0.0580 [0.0196,0.0965]. Worst sampled
root losses were -0.142 and -1.224. The paired consensus-minus-pooling
difference was -0.0140 [-0.0405,+0.0125]. Abstention avoided some bad
recommendations and also enough good ones to reduce total point gain here.

In the exact control, 93 of 256 qualified. Consensus made 7 switches (4
beneficial, 3 harmful), pooling 12 (8 beneficial, 4 harmful). False positives
fell by one in count but increased as a fraction of switches (3/7 vs 4/12).
Worst exact losses were -0.371 and -0.650. Across all screened positions
v1, consensus and pooling respectively selected an exact best legal action
194, 197 and 200 times; mean exact regrets were 0.06514, 0.05745 and
0.05411 BP. The sampled recommendation was diagnostic only.

Stop this consensus model's evidence track. It passed the contrast against
v1 and reduced the false-positive count, but failed the mandatory paired
pooling contrast. The two thresholded panels disagreed on 30/160 midgame
roots, direct evidence of sample sensitivity. Agreement still admitted
three exactly harmful switches. Finite samples can agree by chance, and
v1-to-terminal rollouts in the diagnostic also target a different future
policy than the optimal exact tail. These data cannot apportion the residual
errors between noise and continuation bias. Nothing here measures repeated
deployment or whole-game gain.

Run `node score-consensus-checks.mjs` to check the archived sums, denominators,
paired effects and regret identity. The prior pilot also regenerated its
archived JSON byte-for-byte with the shared panel engine.
