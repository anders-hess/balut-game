# Does an extra margin check help repeatedly through the midgame?

Freeze the policy from the [single-root test](midgame-margin-recheck.md)
before examining new data. Three arms use identical actual dice:
unaltered v1 until the common endpoint, existing +0.25 BP pooled
positive category overrides, and the same overrides with confirmation.
Only at v1's stopping point with 15–18 turns left are positive
category-to-category switches eligible. Confirm the already selected
candidate with a separate 48-stream panel when the initial 16-stream
margin is in [0.25, 0.60] BP, vetoing below +0.25 BP without reranking.
Both panels use the frozen strong continuation, leaving v1 in control
through its stop with five turns left, choosing the exact best category
there and using the fully exact four-turn solver. In the actual paired
game trajectory, the last four turns are integrated optimally under
all three policies. Exact recommendations take precedence wherever
available; this benchmark isolates estimated choices earlier.

Fixed actual seed block: 3960000000–3960000383. Proposal and confirmation
use separate, non-overlapping seed blocks from 4070000000 and 4080000000,
with respectively 16 and 48 disjoint continuation seeds for each turn
and game; the model cannot see the upcoming actual dice. The primary
contrast is confirmation versus unchanged pooling over all 384 games.
The secondary comparisons report each arm against v1, including a count
of games losing at least 2 expected final BP. Stop at the fixed n, not
at a result-dependent interim boundary. Park the variant if the primary
difference is not clearly positive. A favorable result would not itself
clear every decision type or current app readiness.

With Node 24 and GNU g++ 14, from this directory:

```bash
JOBS=8 bash run_margin_recheck_whole_game.sh | cmp - margin-recheck-whole-game-results.json
```

## Results and decision

| Contrast | Mean BP per game | Nominal paired 95% | Better / worse / equal | At least 2 BP worse |
| --- | ---: | ---: | ---: | ---: |
| Original pooling minus v1 | +0.13493 | +0.03951 to +0.23036 | 100 / 61 / 223 | 9 |
| Confirmation minus v1 | +0.14975 | +0.06808 to +0.23142 | 77 / 33 / 274 | 3 |
| Confirmation minus original pooling | +0.01482 | −0.04506 to +0.07469 | 35 / 39 / 310 | 5 |

The confirmation arm invoked a second panel 134 times and vetoed
81 proposals. It changed categories in 111 games versus 162 for
original pooling. Its worst gap relative to v1 was −3.264 BP, compared
with −3.698 for original pooling. The tail-count comparison is
descriptive; the primary comparison does not establish a net
improvement over the simpler policy. Park the extra check rather than
retune these margins. Original pooling has another positive independent
cohort under the common four-turn endpoint, but this concerns positive
category choices in the specified window only.

Aggregation verifies complete seed coverage and all BigInt-to-score
differences. Identical-endpoint assertions cover paths with no switches
or no confirmation vetoes; the original selector agrees with the
archived implementation on the first game's eligible decisions. The
first four outcomes were independently rerun from a fresh compilation
and matched the archived smoke SHA-256. No app performance was measured.
