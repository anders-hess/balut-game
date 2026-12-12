# Midgame scoring candidates omitted from V1's displayed list

V1 has always scored each legal category and compared holds. Its displayed
list (up to five) can omit a legal positive score, due to the displayed
positive-BPIV filter or ordering. This experiment asks whether expanding
the **candidate set of a separate rollout policy** recovers better scoring
choices. It does not imply V1 failed to compute the candidates.

Freeze 128 fresh V1 prefixes, even seeds at the actual stop with 16 turns
left, odd seeds with 12. Count all roots in the denominator. The two
experimental arms differ only when V1 banks a positive score and at
least one other legal positive score is omitted from its displayed list.
Score enumeration from the live scoring function is checked against an
independent legal-action enumeration. Neither arm changes holds, stop
timing, scratches, or subsequent V1 recommendations.

For each eligible position, give each legal positive category the same
24 paired fair-dice continuations under unchanged V1. Select the best
alternative if it clears +0.25 estimated Big Points over V1; ties use
lexicographic action ID. The restricted arm can only select a shown
category; the expanded arm can select all. Freeze both picks before
running an independent 48-stream audit. Both arms share those streams
and use the same continuation (V1 down to seven remaining turns, then an
exact optimal value before the first roll). No switch contributes zero.
The audit estimates the midgame counterfactual, it does not prove a
midgame action optimal. Keep the 12- and 16-turn windows separate; the
same result cannot be assumed across the full game.

## Reproduce

From this directory with Node 24 and a C++20 compiler:

```bash
out=$(mktemp -d)
pids=()
for i in 000 016 032 048 064 080 096 112; do
  node midgame-hidden-score.mjs measure "$i" "$((10#$i+16))" > "$out/rows.$i" & pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p" || exit; done
cat "$out"/rows.* > "$out/picks.jsonl"
node midgame-hidden-score.mjs counts "$out/picks.jsonl"

g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER \
  -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_COMPACT_REWARD_STATE -DORACLE_BEFORE_ROLL \
  -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS \
  -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o "$out/batch"
pids=()
for i in 0 1 2 3 4 5 6 7; do
  node midgame-hidden-score.mjs audit "$out/batch" "$out/picks.jsonl" "$i" "$((i+1))" > "$out/audit.$i" & pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p" || exit; done
cat "$out"/audit.* > "$out/audit.jsonl"
node midgame-hidden-score.mjs report "$out/picks.jsonl" "$out/audit.jsonl"
```

## Results and decision

76 of 128 roots contained an omitted positive category; 72 met the
positive-V1 eligibility rule. At 16 turns the expanded policy changed
8/64 picks, seven to omitted categories; the restricted policy changed
1/64. At 12 turns neither changed any pick in 64 starts.
All 768 exact-seven endpoints solved, and 32 cold repeats matched.

| Per start at 16 turns | Mean estimated BP | Nominal paired 95% |
| --- | ---: | ---: |
| Restricted vs V1 | +0.0052 | −0.0050 to +0.0153 |
| Expanded vs V1 | −0.0164 | −0.0540 to +0.0211 |
| Expanded vs restricted | −0.0216 | −0.0575 to +0.0144 |

Five of the seven extra switches lost in the independent audit. The 12-turn
ties say only that the fixed proposal gate triggered no decisions, not that
the existing choices were proven optimal. The first 16 selection rows
replayed byte-for-byte; the summary is reproducible from the two data files.

Do not adopt the general expansion gate. Both omitted Choice 25 switches
had positive audit estimates (+0.34 and +0.42) against banking 15 in Fives
or 18 in Sixes, while the other five omitted choices were negative. This is
a post-hoc hypothesis from two roots, not evidence for a new rule. Before
any promotion, run a new pre-specified cohort for that specific category
trade-off, with fixed threshold, independent continuations, and explicit
measurement of false positives. Do not mix it with the older rule
about stopping vs rerolling for Choice 25. No live changes.
