# Exact joint timing, hold and scoring benchmark at eight turns

Research only, Dec 12, 2026. A stronger early/midgame hold model did not
replicate. Before fitting another surrogate, measure where a better advisory
policy can improve in a tractable slice. Earlier category-only and hold-only
tests fixed complementary choices; this one evaluates all eight combinations
on identical boards, and includes boards where V1 decides to bank.

## Method

Draw 72 new prefixes played by V1. At the second roll with eight turns left,
choose between banking and one last reroll. For each of the 252 possible
last-roll multisets, solve all legal category successors with an optimal
seven-turn continuation. Keep zero scores in the legal set. Compute each
hold's expectation over the exact ordered dice distribution (represented by
integer multiset multiplicities), and the score-now value at the visible dice.

Independently switch each decision family from V1 to a conditional exact
maximum: **category** at every scoring opportunity (now or after reroll),
**held dice** if rolling, and **timing** (bank or reroll). When timing changes
but held dice are kept as V1, use V1's best reroll action, even if it would
have banked. When optimizing a single family, respect the other two flags.
The base is V1 for this suffix of a turn, followed by the same optimal tail
as all comparisons. The joint policy is fully optimal from each observed
root, not from the start of these games, and not a proof about earlier turns.
Starts that do not reach the second roll count as zero gain, because the
policy changes nothing there. Conditional stop/roll breakdowns exclude these.

Report strict improvements and effects for every subset, interaction terms
by inclusion-exclusion, and order-independent attributions averaging the
six sequential orders (Shapley). The interval describes variation across
prefixes; each action difference is exact. All 8 cube values must be monotone
as restrictions are removed and their attributions must sum exactly to the
joint gain. In the first reached root per worker, compare shared/cold values,
check every final-roll V1 scorer at the app's entry point, and independently
enumerate ordered dice to check the multiset roll integrals, for every hold.

## Reproduce

From this directory with Node 24, GCC and Bash:

```bash
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_BEFORE_ROLL -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  -DORACLE_BATCH_UNIT_HOLDS -DORACLE_HOLD_MAX_LATTICE exact-boundary-batch.cpp -o /tmp/joint-batch
D="$PWD/exact-eight-joint-policy.mjs"
out=$(mktemp -d)
cd "$out"
pids=()
for i in 00 09 18 27 36 45 54 63; do
  node "$D" measure /tmp/joint-batch "$i" "$((10#$i+9))" > "rows.$i" & pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p" || exit; done
cat rows.* > holdout.jsonl
node "$D" report holdout.jsonl > report.json
```

## Results

Average change in exact expected final Big Points per sampled prefix. The
V1 baseline is V1 only at this second-roll position and through its next
scoring decision, not an all-game V1 baseline.

| Choices optimized | Mean gain | Nominal 95% across prefixes | Strict improvements |
|:---|---:|:---|---:|
| Category | +0.03595 | [+0.02677, +0.04513] | 53 / 72 |
| Held dice | +0.00897 | [+0.00331, +0.01462] | 15 / 72 |
| Timing | +0.00000 | All ties | 0 / 72 |
| Category and held dice | +0.05025 | [+0.03885, +0.06165] | 56 / 72 |
| All three | +0.05025 | [+0.03885, +0.06165] | 56 / 72 |

Of 72 new prefixes, 69 reached the second roll (66 V1 rerolls, three V1
banks). There were no losses. None of those roots had a strict timing flip,
even after optimizing holds and categories, but three observed bank choices
are too few to generalize. The two remaining timing-inclusive variants
equaled their no-timing counterparts on every root.

The exact category–hold interaction averaged **+0.00533 BP** (nominal 95%
[+0.00228, +0.00839]; 17 positive, two negative). Finding the best hold adds
+0.01430 after exact scoring is enabled, versus +0.00897 under V1 scoring.
Attributing the joint improvement across all six orderings assigns +0.03862
to scoring and +0.01163 to holds, and zero to timing. The largest gain was
+0.19700 BP for one root. Verified 3,343 exact successor values, including
378 cold matches; checked the V1 entry point at all 69 roots and every
final-roll category on eight audit roots (2,016 outcomes). Also checked
every hold's integer dice weighting against ordered enumeration on those
eight boards.

**Decision:** prioritize exact scoring and holds together where the tail is
solvable. Do not spend the next model pass on timing-only changes. Test the
integrated eight-turn policy on fresh complete games against the seven-turn
tail baseline, and include scoring-only as a separate comparator. Then test
whether better continuation values generalize earlier. The positive numbers
above are exact only for the sampled positions under the common tail; they
are not a whole-game estimate, and no policy was promoted to the live app.

Independent root-path check: for the first four reached roots, all 85 full
joint-policy action numerators matched the native direct root solver. Build
that checker with
`g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE -DORACLE_EXTENDED_INTEGER -DORACLE_HOLD_LATTICE ../oracle-v47/exact_reachable.cpp -o /tmp/joint-root`,
then run
`node exact-eight-joint-policy.mjs audit-native /tmp/joint-batch /tmp/joint-root`.
