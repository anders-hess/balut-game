# Paired full games: exact nine-turn route including the first decision

Research only, Dec 12, 2026. Verify that the exact first-decision
improvement identified offline can be played end-to-end. Use 96
untouched seeded complete games, same V1 prefix through the first
dice of the ninth-from-last turn, and the same dice innovations per
turn, roll and die position in all arms:

1. **V1:** no overrides.
2. **Tail8:** play V1 at nine turns, then use an exact solver for all
   remaining actions.
3. **V1 first:** take V1's first action at nine turns, then use the exact
   solver from the next decision onward.
4. **Tail9:** use the exact optimum from the first decision with nine turns
   remaining.

Use actual final scores after rolling the whole game and, separately,
the exact conditional expected score contrasts from the ninth-turn
root. For the latter, integrate V1's entire turn into exact eight-turn
successor values with a common expected value denominator. Comparing
Tail9 to V1 first isolates the incremental gain from that first action.
An individual realized game can still lose against V1 given the dice.
The per-action solver uses 250,000 states and a 60-second timeout; the
exact successor batch likewise caps each aftercard at 250,000 states
and each batch at 180 seconds. Record any caps/timeouts, never silently
substitute V1 for an exact route in a reported full-game contrast, and
report complete-game and conditional coverage separately. Preserve V1's
action when it is itself optimal. No app, deployment, or draft changes.

## Reproduce

From this directory with Node 24, GCC and Bash:

```bash
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_EXTENDED_INTEGER \
  -DORACLE_RESEARCH_DEEP_BATCH -DORACLE_COMPACT_REWARD_STATE -DORACLE_BEFORE_ROLL \
  -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS -DORACLE_BATCH_UNIT_HOLDS \
  -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o /tmp/n9full-batch
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_EXTENDED_INTEGER -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  ../oracle-v47/exact_reachable.cpp -o /tmp/n9full-native
D="$PWD/exact-nine-full-games.mjs"
out=$(mktemp -d)
cd "$out"
pids=()
for i in 00 12 24 36 48 60 72 84; do
  node "$D" measure /tmp/n9full-batch /tmp/n9full-native "$i" "$((10#$i+12))" > "rows.$i" & pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p" || exit; done
cat rows.* > holdout.jsonl
node "$D" report holdout.jsonl > report.json
```

## Results (Big Points per game, 96 paired full games)

| Comparison | Realized mean | Nominal paired 95% | Wins / ties / losses |
|:---|---:|:---|:---|
| Tail8 vs V1 | +0.344 | [−0.048, +0.735] | 27 / 52 / 17 |
| V1 first vs V1 | +0.396 | [+0.033, +0.759] | 29 / 50 / 17 |
| Tail9 vs V1 | +0.417 | [+0.034, +0.799] | 30 / 49 / 17 |
| V1 first vs Tail8 | +0.052 | [−0.139, +0.243] | 8 / 81 / 7 |
| Tail9 vs Tail8 | +0.073 | [−0.139, +0.285] | 11 / 75 / 10 |
| Tail9 vs V1 first | +0.021 | [−0.099, +0.140] | 5 / 87 / 4 |

The exact conditional expectation on the same prefixes was +0.06932 BP
for Tail9 vs Tail8 [+0.05792, +0.08073], +0.04775 for V1 first vs Tail8
[+0.04035, +0.05515], and +0.02157 for Tail9 vs V1 first
[+0.01300, +0.03015]. Tail9 improved the exact expectation on 88
prefixes vs Tail8 and 34 vs V1 first, with no expectation losses.
Those numbers replicate the earlier 64-prefix result (+0.06275 for
the full turn, +0.02300 for the first action). The realized incremental
contrasts remain too noisy to resolve independently at this sample size;
the positive nominal Tail9–V1 result includes the whole exact tail.

All 96 complete and conditional pairs solved, no timeouts, caps, or
fallbacks. The V1 entry action at the horizon matched the current engine
on all 96 roots. Total: 3,728 exact decision solves, of which 326 at
nine turns, and 3,298 cache hits. The V1 expectation path used 1,229
exact score successors, 116 cold-matched. Two full-game rows replayed
byte-for-byte, and the previous 64-prefix report regenerated exactly.

**Decision:** retain the exact nine-turn route as a late-game research
candidate, not a deployment. Next expose a research-only player impact
payload for the verified exact route, ranking all legal moves by exact
expected final Big Points and showing signed deltas to V1. Exercise
negative, zero and strict positive choices and a no-solve fixture, so
the future display cannot label estimates exact. Opening and midgame
decision quality remains a separate unsolved part of the goal.
