# A third scoring choice when v1 and v2 disagree

The existing field model and v1 sometimes choose different fields after stopping. Does an overlooked third field beat the current v2 candidate? Fix stopping, dice, and all later decisions. Sample six natural positions from each of opening t22–28, early middle t17–21, and late middle t12–16, at most one per game. Only positive legal third scores qualify. Select the most promising third option per position on 16 paired continuations, then evaluate it on 64 independent paired continuations alongside the v1 action as a separate comparator. Comparing the v1 action here does not mean playing v1 for the remainder.

Root seed block 928701000+, fit 928801000+, control 928901000+, with unique 1024 offsets per root. Frozen expanded scoring and score bridge govern all later turns until the shared exact seven-turn solver takes over. Shared endpoint values are checked against cold solves. Require fit ≥ +0.04 and control mean minus 3.3 SE > +0.04 for provisional admission. This targeted sample does not estimate overall improvement in games.

## Screen result

37 prefixes, 18 positions, 22 third options, 4,019 exact boundary queries and 72 cold matches. No opening nomination. Two midgame nominees: an early one lost −0.228 BP in independent control; a late one gained +0.243 (conservative lower bound −0.186). No admission. The worst counterfactual was −1.720 BP. The intervention on nominees only was essentially flat in this selected panel (+0.00084 BP per sampled position). The v1 action estimate is recorded for each root, not used to select the third option.

## Larger independent follow-up

Freeze the late candidate (t13 Fours 4 to Choice 22), an exploratory positive opening control (t26 Choice 23 to Fours 4), and the early-mid downside control (t20 Choice 23 to Sixes 6). Use 192 additional paired paths per root in new block 929001000+ with the same per-root offsets; no selection on these new paths.

1,778 boundary queries and 12 cold matches. The promising late-mid example repeated: +0.248 BP (nominal 95% +0.124 to +0.371; conservative lower +0.03949, just short of the pre-set +0.04 screen). The alternative v1 action was −0.095 versus the v2 choice on the same follow-up paths. The exploratory opening alternative was −0.013 and the downside control −0.151 (both individually uncertain). This supports investigating the specific Fours-versus-Choice decision on independent scorecards, not adopting a rule from one board. No policy change. The two positive estimates from different path sets are for the same selected scorecard, not independent evidence across scorecards.
