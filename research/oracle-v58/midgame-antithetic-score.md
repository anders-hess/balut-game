# Test complementary dice streams for midgame scoring decisions

Test whether a variance reduction trick yields better decisions at the same
simulation budget. Freeze 64 new V1 games, evaluate the actual V1 stop with
16 turns remaining, and compare the selected positive score with the highest
ranked other positive category **among the choices V1 displays**. Do not
change stop, hold, scratch, or timing decisions. Neither arm changes any
other action on the resulting trajectory.

For both arms use nominally fair continuations paired between V1 and the
candidate. The ordinary arm uses 16 independent streams. The antithetic arm
uses the first 8 and their 8 complements (replace every die d by 7−d).
Each complemented stream preserves the fair-roll marginal. The pairing is
useful only if score differences are negatively correlated; no such
correlation follows from the rules. Both arms switch if estimated lift is at
least +0.25 BP; compare equal-sized panels and evaluate the union of switches
on 32 independent continuations per root. Also report the paired realized
suffix on the untouched original game stream. Neither source selects moves.
No-switch or ineligible starts are zero, with inference at root level. The
arm's observed variance uses eight two-stream clusters per root. This is a
one-choice model-based estimate, not a proof of optimality or a whole-policy
improvement.

## Reproduce

From this directory, using Node 24 and GNU C++20:

```bash
out=$(mktemp -d)
pids=()
for i in 00 08 16 24 32 40 48 56; do
  node midgame-antithetic-score.mjs measure "$i" "$((10#$i+8))" > "$out/rows.$i" & pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p" || exit; done
cat "$out"/rows.* > "$out/primary.jsonl"
node midgame-antithetic-score.mjs report "$out/primary.jsonl"

g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER \
  -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_COMPACT_REWARD_STATE -DORACLE_BEFORE_ROLL \
  -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS \
  -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o "$out/batch"
pids=()
for i in 0 1 2 3 4 5 6; do
  node midgame-antithetic-exact-audit.mjs measure "$out/primary.jsonl" "$out/batch" "$i" "$((i+1))" > "$out/audit.$i" & pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p" || exit; done
cat "$out"/audit.* > "$out/audit.jsonl"
node midgame-antithetic-exact-audit.mjs report "$out/primary.jsonl" "$out/audit.jsonl"
```

The audit keeps both policies frozen, uses 64 additional disjoint paired
streams per switched root, and integrates the final seven turns exactly
from each resulting scorecard. Midgame rollouts leading into those tails
still sample dice and follow V1, so midgame gains are estimates.

## Results and decision

25 of 64 starts gave a positive challenger in the displayed set. The
ordinary rule switched 4; the antithetic rule switched 5; two overlapped.
The mean variance across two-stream cluster averages was 1.630 BP² for
ordinary draws and 1.603 BP² for complementary draws, about 1.6% lower on
this sample. Small changes in noise near the threshold do not guarantee
better decisions: of the three antithetic-only switches, all three lost
on the first independent panel.

| Mean per 64 starts | Ordinary vs unchanged V1 | Complement pairs vs unchanged V1 | Complement minus ordinary |
| --- | ---: | ---: | ---: |
| 32 independent V1 continuations | +0.0107 BP | +0.0078 BP | −0.0029 BP |
| 64 additional continuations with exact 7-turn tail | −0.0097 BP | −0.0013 BP | +0.0084 BP |

The nominal 95% root-paired interval for the last contrast was
[−0.0174, +0.0342]; neither rule's comparison to V1 cleared zero.
The realized single-game suffix sample was likewise inconclusive.
All 896 endpoints in the exact-tail audit solved, with 56 cold comparisons
matching. The first eight primary roots replayed byte-for-byte; both
committed reports regenerate from their data.

**Do not adopt either rule on these data.** The alternative generator was
deliberately restricted; the result does not rule out improvements elsewhere
in midgame, or from improving the underlying forecast rather than remapping
ordinary dice. A next test should change how candidate actions are proposed,
with last-reroll/score trade-offs and score categories that V1's displayed
five exclude tested separately. The live app was not changed.
