# Independent confirmation of near-margin midgame score overrides

Fixed sample: 128 fresh v1 games starting at seed 3950000000. Use the
first eligible choice where v1 scores a positive value and another
positive category is available at 15–18 remaining turns. A no-change
or ineligible game contributes zero gain. The 16-scenario proposer
is the frozen pooled score recommendation with the +0.25 BP gate.
For an already proposed override with margin in [0.25, 0.60] BP, a
separate panel of 48 paired continuations must assign that exact
candidate a gain of at least +0.25 BP against v1, else retain v1.
Recommendations above +0.60 BP are unchanged, and the second panel
never reselects an alternative. Compare both recommendations using
a disjoint 32-stream paired evaluation panel for every proposal.
Actual, original proposal, confirmation and evaluation seed blocks
do not overlap. Both continuations use the frozen strong evaluator:
v1 holds and scores until its stop at five turns, optimal category
there, then the same exact four-turn solver. Model estimates do not
take precedence over an available exact action optimum.

The primary contrast is confirmation minus the original pooled
recommendation over all 128 games; the comparison to v1 is secondary.
A candidate merits a follow-up only with positive lower 95% bound
on the primary contrast, or with a material reduction in worst
estimated regret (at least 0.25 BP) and a lower bound above −0.02
BP per position. This is a fixed single-decision experiment, not
evidence of a whole-game gain or readiness for deployment.
The estimates in the evaluation panel still have sampling uncertainty.

Reproduction with Node 24 and GNU g++ 14:
```bash
bash run_midgame_margin_recheck.sh | cmp - midgame-margin-recheck-results.json
```
The summary checks that all fixed seeds appear exactly once.
Integer checks cover both endpoints of the near-margin band and
the first value outside each bound.

## Results

All 128 prefixes provided an eligible choice. Pooling proposed 15
switches. Ten were in the recheck band and four passed; the five above
the band remained untouched. The six vetoes eliminated four estimated
losses (1.774 BP total) and sacrificed two estimated gains (0.705 BP).
These are outcomes under the fresh evaluation panel, not exact labels.

| Measure per sampled position | Mean BP gain | Nominal paired 95% |
| --- | ---: | ---: |
| Original pooling minus v1 | +0.01212 | −0.00983 to +0.03407 |
| Confirmation minus v1 | +0.02047 | +0.00625 to +0.03469 |
| Confirmation minus original pooling | +0.00835 | −0.00806 to +0.02476 |

The worst estimated change versus v1 improved from −0.547 BP to zero
on this sample. That meets the prespecified secondary follow-up screen,
but the primary contrast still crosses zero. Only 15 switches were
observed, and zero estimated losses among nine retained switches is
not proof that none are harmful. The added simulation effort is also
not benchmarked for app use. Do not adopt on these data. Run a fresh,
frozen, paired whole-trajectory comparison against the original pooling
policy, including changes in loss tails and missed gains.

An independent compilation and four-game smoke run matched the
corresponding first four rows of the full multi-worker run exactly.
