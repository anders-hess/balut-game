# Causal category rollout pilot

Base d809ca32f10d562b9b2340bdc8410a0f20545fc7. Use the first v1 stop with
15–18 turns left at which v1 wants positive points and at least two categories
can score positively. Preserve every hold and stopping decision. At the root
rank all positive categories and prefer v1 on ties. No fitted weights.
Development, model-selection and holdout blocks start at 3880000000 (12
streams), 3881000000 (16), and 3882000000 (48), respectively. Keep both
predefined policies visible on all splits. The predesignated challenger
uses the stronger continuation; the middle block is a diagnostic, with no
selection of a threshold or winner using holdout data.

For root offset i reserve 32 seeds from the corresponding continuation block
3890000000, 3891000000 or 3892000000 plus 32i. Eight paired continuation
streams select an action. Sixteen new paired streams evaluate that fixed
selection. The same streams and indexed innovations are used across root
actions and continuation policies. The guide sees only the current dice,
scorecard and counters. The actual subsequent test streams are unavailable
when selecting the root action.

Both policies follow v1 until four turns remain, except that the stronger
one takes the best legal scoring category exactly at the five-turn v1 stop.
This is feasible because every scored successor is an exact four-turn
before-roll query. The maximum is computed separately for each observed
state; it does not inspect future dice. Both endpoints use the same
optimal four-turn solver. The rest of the simulated continuation is a
specified policy, not optimal play. Matched comparisons subtract the v1
root category under the *same* continuation. The secondary contrast values
both root selectors under the common stronger continuation, cancelling
the separate benefit of the five-turn scoring upgrade. Intervals are nominal
paired normal intervals across eligible roots, averaging test streams within
root. Per-screened means assign zero to ineligible games. Loss counts and
worst loss in midgame are signs and minima of the sampled root means.

A separate diagnostic screens 64 five-turn roots from 3883000000. Since the
normal four-turn endpoint would reveal the exact answer immediately, use
eight paired, playable v1 continuations to terminal scores for this diagnostic
only (3893000000+32i through +7); then compare the recommendation to exact
values for *all* legal categories. Record ties for best, false positives
(strictly worse switches versus v1), and absolute regret. This diagnostic
mixes finite sampling error with differences between v1 and optimal tail
play. In actual play an available proven optimum always supersedes estimates.

Run from this directory:
```bash
bash run_causal_score_rollout.sh > /tmp/causal.json
cmp /tmp/causal.json causal-score-rollout-results.json
```

## Holdout findings

All 48 midgame roots qualified. With v1 continuation the selector switched
22 times (14 positive, 8 negative on evaluation), mean +0.08937 BP per root
[-0.04557,+0.22431], worst -1.26974. With exact category choice at the
five-turn stop it switched 22 times (12 positive, 10 negative), mean
+0.07782 [-0.05419,+0.20983], worst -1.27422. In evaluated candidate
trajectories the later category upgrade was strictly beneficial 590 times;
these are path counts, not independent games. On the common stronger
continuation the stronger selector minus plain selector was -0.00160
[-0.00473,+0.00153]. This direct contrast does not show better midgame
recommendations from the improved late policy.

The separate five-turn control qualified 27/64. The sampled selector chose
an exact maximizer on 23/27 and made seven switches, four strictly worse
than the v1 category. Its mean exact regret was 0.05566 BP per eligible
root; mean gain versus v1 was -0.01152 and the worst switch cost 0.95505.
The midgame holdout has a positive point estimate with intervals spanning
zero, so no adoption. This is a one-decision experiment. No test of repeated
live overrides or whole-game gain was performed.
