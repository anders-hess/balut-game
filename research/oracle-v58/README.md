# Oracle 2.0 v58 — action-level Bellman baseline

Research only, based on the cumulative v57 branch. This does not change the live
recommendation engine, app, exact 1–7 research router, or deployment.

## Objective and release gate

Maximize **expected final Big Points** under optimal adaptive play. Compare v2
against the actual v1 recommendation on the same positions and full-game dice
streams, not against a recreated heuristic. V2 must improve across early
(20–28 turns left), middle (11–19) and late (1–10), not hide weak phases behind
an overall average. Stratify by score-now/category, zero/scratch, keep/reroll,
rolls left, contest between open categories, and threshold/bonus situations.
Tie where both engines already choose optimal moves. Report losses instead of
claiming universal dominance. Keep latency, memory, timeout and legal-action
coverage as separate gates; evaluate phone latency before proposing any release.

- Where exact reference Q values exist, publish regret against optimal Q for
  both engines, all-action coverage, top ties and worst losses by stratum.
- Else use paired, fixed-seed, held-out **full games** and checkpoint rollouts.
  Couple dice streams, record paired differences and uncertainty by complete
  game/seed, and distinguish performance evidence from mathematical proof.
- Use exact Bellman when within the validated resource envelope. At other
  roots expose sound intervals/certification where available, and separately
  label any estimate used to rank unresolved moves. Do not silently downgrade.
- Do not merge to main, migrate, or deploy without Anders's approval.

## What v58 adds

Propagates the v57 physical lower/upper rewards through one or two turns using
the live app's scoring and column selection, including zero scores for invalid
combinations. Uses every distinct hold of fewer than five dice; keeping all
five without a reroll is represented by score-now or an equivalent later state.
Equal-valued physical dice are interchangeable. On the locked opening
1–3–4–4–5 there are 23 reroll multisets + 7 score actions = 30; the old
v57 27-type result erroneously included hold-all and omitted four score zeroes.

At the frontier, replace every remaining slot by its category's minimum or
maximum score (derived from the real scorer). Final reward is monotone in
each cell: category awards and the nonlinear total Small Points bonus are
nondecreasing. These completions thus bound every continuation path. Maximizing
over legal choices and taking nonnegative weighted averages preserve the
inequality, so the resulting action intervals enclose the true optimum. With
no unfilled slots at the frontier the bounds coincide with actual terminal
Big Points and the computation is exact. Each dice transition has mass
6^5 = 7,776 after integer normalization, and shorter paths are padded by
multiplying by the same denominator. No floating-point comparisons are used
to certify an action. A proved best action may tie; a full ranking is not
claimed merely because a best action is certified.

The default evaluates the final one or two turns exactly and otherwise the
current turn as a bounded calculation. Two-turn lookahead is optional at
earlier roots. These bounds are a building block, not a competitive early-game
policy. The current research component does not supersede the existing native
exact solver or previous v51 opening bounds.

## Reproduce

From the repository root, run `bash research/oracle-v58/run_checks.sh` (recent
Node.js and g++ with C++20; no npm dependencies). This uses the independent
v47 native Float64 solver for action-set and Q cross-checks, exact two-turn
and bounded three/four-turn cases, and calls the unmodified v1 recommendation
on the endgame suite. Cases are synthetic and seeded; they are not a
representative estimate of gameplay performance. Run the existing v51 suite
separately with `bash research/oracle-v51/run_checks.sh`.

Next: combine the existing exact tail and tighter admissible intervals in a
research-only comparison runner, then stratify paired v1/v2 games. The locked
ordinary 28-turn opening remains uncertified.

## First measured baseline

- Last 1–2 turns: 60 positions and 881 action Qs agree with the separate native
  solver (maximum absolute difference < 4e-15 Big Points). One position chose
  a strictly better move than v1, and 59 tied under exact Q. In the non-tie
  (5–3–2–3–6, no rerolls, two turns left), scoring Fives instead of Choice
  improves expected final Big Points by about 0.136.
- 3–4 turns left: 110/110 actions on eight positions enclose native exact Q;
  two-turn lookahead tightens 56 intervals over one-turn lookahead.
- Locked opening: 30/30 legal actions included, 0 pruned, 0 top certificates.
  The previous v51 suite still passes its 92 prior Q checks and 30 opening
  upper-bound regression checks.
- Current app source tests: 151 pass, and the app builds. The unfiltered
  Vitest run discovers two pre-existing standalone research scripts (v41/v42)
  as suites and fails them with “No test suite found”; this iteration doesn't
  alter those scripts or the app test configuration.

## Paired full-game comparison runner

`node research/oracle-v58/paired-benchmark.mjs 8 580200` plays both policies
over complete 28-turn games with identical seeded dice innovations indexed by
turn, roll and die position. `node research/oracle-v58/paired-benchmark-checks.mjs`
checks deterministic streams, valid rerolls, phase accounting and a full paired
game. V1 calls the actual deployed-source recommend function. The experimental
arm also uses V1 for turns 1–26, then replaces a V1 move only if exact final Big
Points expectations strictly favor another action. This cleanly isolates the
last-two-turn contribution, not the strength of a complete Oracle v2.

The frozen eight-pair smoke test (`paired-smoke.json`) had eight equal final
scores. The candidate evaluated 42 decisions with exact Q, overriding V1 once
with +0.005365 expected final Big Points under optimal continuation. The same
dice realization can produce equal results even after an expectation-improving
move. No useful uncertainty estimate is available for this tiny, all-tie sample,
and it is not evidence that the full v2 beats V1. Early and middle were deliberately
identical. Use a larger independent set and add phase-isolated experimental
policies before drawing performance conclusions.

## Exact three- and four-turn research option

Pass `lookahead: 3` or `lookahead: 4` to the Bellman evaluator. The default
still only computes the final two turns exactly; the deeper research option
may take seconds and is not enabled in the app. A position with three or four
unfilled slots respectively has exact Qs, not an estimate, when run to its
terminal horizon. Earlier positions evaluated to those frontiers are bounded.

Two optimizations keep deeper exact arithmetic workable. At a scoring node,
each distinct score in each open category is evaluated once, then reused for
all roll histograms yielding that score. The memo key keeps open-slot counts,
category sum progress or positive-score counts as appropriate, and combined
Small Points. For the live rules, these determine the terminal reward and the
effect of any legal future category score. Filling left versus right changes
the displayed column but not available categories or future updates. Thus equal
keys have the same continuation value by induction on the remaining turns, for
both terminal payoff and the coordinate-wise frontier completions. The root
still reports the concrete column selected by the real scorer.

The extended check compared all 406 legal-action values on 24 three/four-turn
positions against the independent v47 C++ solver. Maximum difference was
1.43e-14 Big Points; reversing scorecard columns left the exact
integer action values unchanged. V1 had strictly positive regret on two of the
24 positions. The slowest of these sampled evaluations was about 2.4 seconds
in the research environment while other benchmarks were running; this is
neither a latency envelope nor a measurement on a phone. Source tests (151)
and the app build still pass.

Next: measure direct use of the native deeper tail (with explicit state limits
and validation at overlapping horizons), profile exact computation for
five-to-seven-turn boards, and separately develop middle- and early-game
policy candidates. Do not equate exactness at the end with evidence that the
overall app is stronger.

### Paired tail-depth experiment

Run `node research/oracle-v58/paired-benchmark.mjs 32 581000 2` and repeat
with `4` as the last argument. Frozen results are in `paired-tail-depth.json`.
Both runs had the same V1 scores on all 32 dice streams. Final differences:

| Policy | Mean Big Points vs V1 | Wins / ties / losses vs V1 |
| --- | ---: | ---: |
| Exact last 2 turns | +0.03125 | 1 / 31 / 0 |
| Exact last 4 turns | +0.18750 | 4 / 27 / 1 |

The four-turn option gained **+0.15625 Big Points** over the two-turn option
on these same streams (3 wins, 28 ties, 1 loss; approximate paired 95% interval
−0.228 to +0.541). The sample is small, with many ties, so neither the
estimated uplift nor the simple normal interval should be taken as decisive.
The four-turn policy improved 43 of 350 observed exact choices under
optimal continuation: 25 of 223 V1 rerolls, 13 of 39 proposed scratches and
5 of 88 positive scores. The largest local gain was 1.493 expected Big Points
on a proposed scratch with four turns left. These are local comparisons at
the four-turn policy's visited positions; the regret amounts must not be
added up as a claimed average gain per game. The realized −3 loss on one
stream does not contradict an optimal expected-value choice. Earlier turns
are identical to V1 by design and were not improved in this experiment.

## Budgeted native solver at five to seven turns

The existing v47 native solver can calculate the full terminal-horizon
Bellman recurrence using Float64. An opt-in `ORACLE_REUSE_HOLDS` build
computes each hold's expectation once per reroll pass. Given the same
scorecard and number of rerolls, a hold's value depends only on the held
dice multiset; any unheld values are replaced by independent throws.
Both builds take the same weighted sum in the same order and the same
maxima over legal actions. This removes repeated work without changing
the recurrence or the traversal of board states.

Use `bash research/oracle-v58/run_native_probe.sh --checks` to validate the
native adapter and resource exits. Use the same command without `--checks`
for the reproducible probe. The optional positional parameters are game
count, seed base, state cap, timeout in milliseconds, and a larger retry
cap (zero disables retries). The default probes the first decision of turns
with 4–7 remaining on eight simulated V1 games, seeds 582000–582007, with a
50,000-state cap and 12-second per-process timeout. If the state cap is hit,
a separate 200,000-state research retry is allowed. Exhaustion and timeout
return explicit states without Q values or a recommendation. Unexpected
subprocess failures throw instead of being called budget failures.

All solved actions are checked against the live-rule legal set and the
independent one-turn rational bounds (with a tolerance for float comparisons).
At four remaining turns, the probe also compares both builds bit for bit and
cross-checks against full-horizon BigInt values. Five-to-seven-turn results
are **full-horizon Float64 calculations**, not rational certificates. Counts
of improving moves use a numerical tolerance and do not establish realized
game-level uplift or phone latency. The source and production app never
invoke this opt-in experiment.

| Turns left | Solved at 50k | Solved after retry | Largest V1 regret among all solved |
| --- | ---: | ---: | ---: |
| 4 | 8/8 | 8/8 | 0.115 Big Points |
| 5 | 8/8 | 8/8 | 0.130 Big Points |
| 6 | 8/8 | 8/8 | 0.200 Big Points |
| 7 | 6/8 | 8/8 | 0.150 Big Points |

At four turns, 198 action values matched bit-for-bit between native builds;
maximum difference from the independent integers was 1.16e-14 Big Points.
Hold reuse was about **39× faster at the median** on these eight measured
four-turn states (internal solver time only, excluding process startup).
Both seven-turn retries solved on the measured machine at 56,009 and
70,641 states, taking about 0.80 and 1.00 seconds. In the 24 positions with
five to seven turns left, nine V1 actions had positive numerical regret
after retries; all nine were reroll choices. This first-decision sample
does not measure later-roll category and scratch choices. The raw sample
is in `native-tail-probe-results.json`; state and timing results are not
a worst-case guarantee.

Next: validate or enclose the native arithmetic at this depth before using
it as a certifier. Test time budgets on held-out positions with all roll
stages and scorecard types, then benchmark an isolated deeper-tail policy
against unmodified V1. This change does not solve earlier phases.

## Exact native integers through seven turns (budgeted research)

The opt-in `ORACLE_EXACT_INTEGER` build replaces native Float64 probability
arithmetic with checked 320-bit integer arithmetic. Compile and verify with
`bash research/oracle-v58/run_integer_tail.sh --checks`, or run the held-out
probe with `bash research/oracle-v58/run_integer_tail.sh` (optional game count,
seed base, state cap, and process timeout in milliseconds). The default is
eight V1-simulated games beginning with seed 583000, at varying roll stages,
with at most 200,000 live/memoized board states and 25 seconds per solver call.
The app does not load or invoke this build.

For D = 7,776, every five-dice histogram has integer probability mass over D.
When retaining dice, multiply the reroll histogram's ordered multiplicity by
`6^(number of held dice)` to obtain the same denominator. A future complete turn
consumes one roll and up to two rerolls, so a pre-roll value with n turns left
is represented over D^(3n). A current action with r rerolls left uses
D^(3(n−1)+r). Scoring now and paths stopping sooner are padded by powers of D.
The recurrence therefore uses only integer addition, multiplication by
integer masses and maxima. Ties and strict regret are decided by numerators,
not by converting to decimal or comparing against a tolerance.

This uses the v47 state quotient. Each transition books exactly the change
in secured Big Points: newly crossed sum threshold, completed qualifying
Straight or Full House, new Balut, or the change in Small Points bonus.
Capacity and threshold progress are retained, and Straight/Full House
remain eligible only while all prior entries are positive. Above 450 Small
Points, whole increments of 50 have already been booked, so only the residue
affects future bonus increments. If even the remaining maximum cannot reach
the next threshold, the future increment is identically zero. These updates
depend only on the quotient state and the action, so they telescope to final
Big Points and preserve the Bellman optimum. A common +2 shift accommodates
negative root values; it is removed in each signed numerator. Even at D^21
the coefficient needs fewer than 280 bits because the shifted physical
reward is at most 34; 320 bits also leaves ample headroom. Overflow is treated
as an error, not saturation.

Every solved action is checked against independently computed rational
one-turn bounds. Three/four-turn positions also require numerator-for-
numerator equality with the independent JavaScript BigInt evaluator. The
Float64 result is a separate arithmetic cross-check, not the proof. A state
limit or timeout produces no exact values (no silent fallback). Proving an
action optimal within a solved position is not the same as claiming a
latency envelope or proving every board with seven turns left will solve
within the budget.

| Turns left | Solved | Exact action values | Strict local gains vs V1 | Slowest solver call |
| --- | ---: | ---: | ---: | ---: |
| 3 | 8/8 | 100 | 0 | 22 ms |
| 4 | 8/8 | 130 | 4 | 62 ms |
| 5 | 8/8 | 134 | 3 | 145 ms |
| 6 | 8/8 | 129 | 1 | 463 ms |
| 7 | 8/8 | 117 | 3 | 1,678 ms |

Raw results are in `integer-tail-results.json`. All 230 overlap actions
matched JS numerators exactly; another 170 matched on the independent
short-horizon fixture suite. Maximum difference from the native Float64
comparison was 8.89e-15 Big Points. With five to seven turns left, V1 was
strictly worse on 6/16 tested rerolls and 1/7 tested positive scores; the
single scratch tested was optimal. The largest strictly better choice
gained about 0.405 expected final Big Points under exact optimal continuation.
There was no timeout or state-limit in this sample, but the explicit cap
test passed. The measured solver times exclude process startup and are not
mobile or worst-case guarantees.

Next: pair the bounded deep-exact policy against V1 on full games, separately
reporting timeouts and fallback choices. Then use exact labels and sound
bounds to test candidate policies for earlier phases. No merge or migration
is implied by these research results.

## Paired full games with a budgeted seven-turn tail

Run `bash research/oracle-v58/run_deep_paired.sh` (optional: games, seed
base, state cap, timeout in milliseconds). The default compares V1, the
exact four-turn policy, and a budgeted exact seven-turn policy over the same
16 full games (seeds 584000–584015). Both experimental arms use the existing
JavaScript exact scorer at one to four turns. The deeper arm additionally
uses the exact native solver at five to seven turns, capped at 100,000
states and 12 seconds per process. V1 is used before each arm's tail, and
at an individual deep decision on state limit or timeout; unexpected
errors fail the experiment. No approximate values are called exact.
V1 is also kept if it attains the exact maximum. Otherwise, among equal
maxima, the stable action-ID rule matches the four-turn benchmark.

The report separates realized full-game differences, exact local regret
where computed, and coverage/fallbacks at each remaining-turn and
remaining-reroll combination. A favorable local choice does not imply
a win on the realized dice stream, and observed pairs are the unit of
analysis, not individual decisions. Run
`bash research/oracle-v58/run_deep_paired.sh --checks` to verify that a real
forced state cap and an injected timeout both recover the four-turn policy.
No app entry point was changed.

| Paired comparison | Mean final Big Points gain | Wins / ties / losses | Approx. 95% interval |
| --- | ---: | ---: | ---: |
| Last 4 exact vs V1 | +0.375 | 4 / 10 / 2 | −0.402 to +1.152 |
| Last 7 exact vs V1 | +0.688 | 6 / 7 / 3 | −0.482 to +1.857 |
| Last 7 exact vs last 4 exact | +0.313 | 5 / 9 / 2 | −0.540 to +1.165 |

The frozen run (`deep-paired-results.json`) solved **135/135** deep decisions
without fallback. Slowest internal native solve: 1.79 seconds and the largest
cache held 24,533 states; neither is a worst-case or mobile measurement.
With five to seven turns left, V1 was strictly below the exact maximum at
30 of 88 observed reroll decisions, 10 of 22 proposed scratches, and 2 of
25 positive scores. Maximum local advantages by type were +0.320, +0.710,
and +0.786 expected final Big Points. The sample is small and the paired
intervals include zero. It does not show improvement in early or middle
play, which is deliberately unchanged, nor settle whether to ship.
The app's 151 source tests and build still pass.

Next: start testing policy candidates for late-middle and middle turns
outside the exact tail. Use the exact tail as a reference at overlapping
positions, compare on held-out paired full games, and keep estimated
advantages separate from admissible bounds and exact scores.

## Mid-game candidate: feasible fixed-category schedule

This research candidate evaluates all present-turn holds and category
choices, then commits the continuation to one dedicated turn per remaining
scorecard slot. During each dedicated turn it maximizes expected Small
Points in that category alone, with the exact dice probabilities and up
to two rerolls. It records the whole score distribution of that policy,
not just its average. The future rolls on different turns are independent
and column placement does not affect the legal categories or payout. Thus
convolution gives the distribution of eventual total Small Points and the
expectation of the real nonlinear bonus. The four sum-category awards, the
two four-positive categories, and per-Balut points are evaluated separately;
linearity of expectation does not require these awards to be independent
of the bonus. The Bellman pass over the current turn uses these future
values, including chances of legal zero scores, and keeps integer masses
over one common denominator.

This computes **a feasible lower bound for each optimal action value**.
It does not prove that the greatest lower bound identifies the optimal
action, except on the final turn where the schedule is empty. The
experimental mid-game arm ranks by these bounds and keeps V1 on ties.
The arm switches to V1 rather than actually following the restricted
continuation after the middle phase, so the bound is on the mathematical
optimum, not a guaranteed value of the experimental hybrid. Fixed
allocation loses the option to switch categories in future turns; that
effect can be especially severe early in the game.

`bash research/oracle-v58/run_schedule_checks.sh` checks the single-category
dice distributions against binomial counts for Fours, Fives and Sixes,
terminal parity for all seven categories, and final payoff sums for one
dedicated future slot. In 16 sampled four-to-seven-turn positions, the
schedule bounded all 242 legal actions from below against the exact native
solver, improving 177 of the physical-minimum lower bounds. Its selected
action was optimal on 14 of 16, versus 13 for V1; one strict improvement
and 15 ties under exact Q. This small, synthetic overlap check is not
evidence of mid-game strength. At the locked opening all 30 actions
received lower bounds; the largest was −0.622 Big Points for the fixed
continuation. It certifies no opening move.

For the held-out smoke test, run
`node research/oracle-v58/schedule-paired.mjs 8 585000`. The two arms use V1
for early and late decisions, so only turns with 11–19 remaining change policy
(late decisions can differ because the boards differ). Compared with V1, the
candidate averaged **−0.75 final Big Points** in eight paired games: two wins,
no ties, six losses (approximate paired 95% interval −2.77 to +1.27). It changed
59/132 V1 rerolls, 3/17 proposed scratches, and 10/56 positive scores in the
middle phase. The frozen results are in `schedule-paired-results.json`.
This sample is too small to determine the true effect, but it does not
meet the promotion gate. Do not use the fixed schedule as the replacement
policy; keep it as a valid bound and negative benchmark. The existing
v58 exact/bounds and paired harness checks passed.

Next: test a small portfolio of adaptive continuations. Compare a V1-guided
rollout candidate on a fresh set of paired seeds and report sampling
uncertainty separately. Consider restricted adaptive category groups to
recover switching flexibility without losing the exact lower-bound property.
Do not tune or claim success on the same eight diagnostic games.

## Two adaptive turns before the fixed schedule

Pass `adaptiveTurns: 2` to allow a second full adaptive turn before the
fixed per-category assignments. This second turn can react to its throws,
choose a hold, score in any open category or intentionally score zero.
The exact rational Bellman update for that turn uses the schedule value
only after its category choice. Its future values are memoized by the
same open slots, category progress and total Small Points as the exact
solver. The denominator for each root action is unchanged: every future
turn still accounts for three chance opportunities, padding shorter paths.

For each fixed current action, the two-turn family includes the original
schedule: choose its next scheduled category, use the same focused roll
policy, and carry out the remaining schedule. Maximizing over the larger
family can only raise the feasible lower bound. If only two turns remain,
there is no fixed tail and this flag is exact. A higher lower bound for
one action than another remains insufficient to certify their ordering.

The extended `run_schedule_checks.sh` tests exact two-turn parity for all
three reroll stages and verifies pointwise that the two-turn bound is no
smaller than the one-turn bound and no greater than the exact action
value on the native reference sample. For the fresh full-game comparison
run `node research/oracle-v58/schedule-paired.mjs 8 586000 1` and repeat with
`2` as the last argument. Both experiments modify only mid-game decisions
with 11–19 turns left, and retain V1 on equal bounds.

Across the 16 exact reference positions, the deeper schedule tightened
177/242 action bounds, with no violations. It chose an exact-optimal
action in 15/16, versus 14/16 for the single adaptive turn and 13/16 for
V1. Mean exact regret was 0.00086, versus 0.00598 and 0.00690 Big Points,
respectively. These are near-end synthetic positions and do not establish
strength in the middle. At the locked opening, the best feasible lower
bound rose from −0.622 to −0.400 Big Points; no optimal move was certified.

| Middle-only comparison on eight fresh pairs | Mean final Big Points gain | Wins / ties / losses | Approx. 95% interval |
| --- | ---: | ---: | ---: |
| One adaptive turn vs V1 | +0.25 | 5 / 1 / 2 | −1.27 to +1.77 |
| Two adaptive turns vs V1 | +0.75 | 4 / 3 / 1 | −0.62 to +2.12 |
| Two adaptive turns vs one | +0.50 | 3 / 4 / 1 | −0.55 to +1.55 |

The frozen data are in `schedule-adaptive-results.json`. Both experiments
had matching V1 scores on all eight seeds. The deeper candidate changed
45/130 V1 rerolls, 2/10 proposed scratches, and 6/63 positive scoring choices.
These counts are decisions changed under the lower-bound ranking, not
proven improvements at mid-game positions. The larger lower bounds are
proved; the average full-game gain is only an estimate with an interval
spanning zero. Note that the one-turn policy also changed sign relative to
the earlier eight-seed smoke test. Do not promote either on these small
samples. Next: isolate and measure the same candidate in early play,
test the middle strategy on a larger untouched sample, and compare with
a V1-guided rollout strategy. Keep thresholds or model tuning separate
from evaluation seeds.

## Phase-isolated validation: early versus middle

Run `node research/oracle-v58/schedule-phase-paired.mjs 16 587000` for the
larger, untouched validation set. Each seed has three complete games using
the same random dice innovations: V1, an early-only override (20–28 turns
left), and a middle-only override (11–19 turns left). Both override arms
rank by the same two-adaptive-turn feasible bounds; outside the assigned
phase their decision rule is unchanged V1. Changing an earlier decision
can still change the later board, so these are separate policy ablations,
not additive estimates for a combined rollout. Both use V1 in the tail
to avoid counting the exact solver's gain as an early or middle gain.

The comparison uses final Big Points and paired game differences. Action
counts are classified by V1's proposed reroll, zero/scratch or positive
score at positions visited by the tested arm. These are counts of changed
recommendations, not counts of mathematically better moves. Internal
evaluation timings (including JavaScript cost and cache behavior on the
test machine) are reported separately and do not predict phone latency.
`node research/oracle-v58/schedule-phase-checks.mjs` verifies phase
boundaries and fallback to V1 on equal bounds. The legacy paired harness
check remains valid. No live or default behavior is changed.

| Override phase | Mean final Big Points vs V1 | Wins / ties / losses | Approx. 95% interval |
| --- | ---: | ---: | ---: |
| Early (20–28 turns left) | −0.50 | 4 / 2 / 10 | −2.00 to +1.00 |
| Middle (11–19 turns left) | −0.19 | 5 / 3 / 8 | −1.56 to +1.19 |

The frozen data are in `schedule-phase-results.json`. Early recommendations
changed 107/261 rerolls, 11/14 scratches and 21/130 positive scores. Middle
recommendations changed 78/271 rerolls, 7/34 scratches and 22/110 positive
scores. These interventions did not produce the targeted gains. Both
intervals include zero, and the original +0.75 middle smoke result did not
replicate on the new seeds. The early evaluation was also slower (p95
506 ms across 405 calls, versus p95 211 ms across 415 middle calls in the
research runtime). Keep the admissible bounds, but **do not promote direct
lower-bound ranking** for either phase. The exact seven-turn result is
unchanged and was not used in these test arms.

Next: estimate the differences between competing actions by rolling them
out with the same future dice under a fixed adaptive continuation, starting
with V1 as the continuation. Compare first on exact tail reference boards
and then on untouched early/middle games. Use separate data for any tuning,
label the rollout values as estimates, keep the direct policy as a control,
and measure worst losses as well as mean gain and compute time.

## Rollout screen: compare two legal moves under adaptive continuation

The next research screen fixes two finalists *before* sampling: the V1
recommendation and the best two-adaptive-turn schedule action, when the
latter has a strictly higher lower bound. After forcing the first move,
both branches play the unmodified V1 policy to the end. A shared stream
of independent fair dice is indexed by turn, roll stage and die position.
For a root during a turn, the observed dice are held fixed and only future
innovations are used; a score-now branch may skip rolls used by its
challenger. The comparison averages paired **final Big Points** differences
and preserves the real scoring, legal holds and scratch actions.

Unlike the fixed schedule calculation, these are **estimates under a
fixed V1 continuation**, not exact Bellman action values or certified
bounds. Even noiseless comparisons under that continuation could disagree
with optimal continuation. A simple diagnostic override gate requires
a sample mean gain of at least 0.10 Big Points and a positive lower end
of the approximate paired 95% interval. Zero-variance and nonpositive
lower intervals do not trigger a move. This is a conservative screening
rule, not a proof of improvement or a reliable significance test at
eight samples. It does not search the remaining moves if V1 ties the
schedule maximum.

Run `bash research/oracle-v58/run_rollout_probe.sh --checks` to verify V1
replay through actual roll checkpoints, conditional rerolls, scorecard
immutability and pairing. Run without the flag for the default probe:
six V1 games starting at seed 588000, first eligible disagreements at
predeclared turns (up to eight exact-tail, two early and two middle).
The seed streams for these conditional rollouts differ from the streams
that generated the root positions. The probe compares exact-tail
choices against true native integer Q, but makes no exact claims for
early or middle moves. This is a position-level feasibility test, not a
full-game estimate of a rollout-based policy. No changes were made to
the current app.

| Phase | Checkpoints scanned | Schedule disagreements | Screened | V1 replaced |
| --- | ---: | ---: | ---: | ---: |
| Exact overlap (5–7 left) | 53 | 11 | 8 | 0 |
| Middle (16 or 12 left) | 30 | 4 | 2 | 0 |
| Early (24 or 20 left) | 32 | 10 | 2 | 0 |

In the exact overlap, six screened challengers were mathematically better
than V1, with gains from +0.021 to +0.366 expected Big Points, and two were
worse. The gate ruled out both losses but also missed all six gains. In
one exact case the estimated rollout gain was +0.281, yet its true
optimal-continuation gain was −0.118. Neither the simulated mean alone nor
a tiny sample is reliable enough for promotion. The early estimates were
+0.75 and +1.00 BP and the middle estimates −1.125 and −0.125 BP, all with
intervals spanning zero. These are individual conditional positions,
not independent full-game effect measurements.

Each screen took about 25–70 seconds on this research machine (32 paired
continuations per exact-overlap root and eight per earlier root). The
frozen diagnostic pairs are in `rollout-probe-results.json`. The current
approach is too slow and inconclusive to replace V1. Next: accelerate
only the research V1 continuation (reuse repeated hold expectations and
skip display-only work), prove top-action parity against the deployed
V1 source, and rerun the original paired streams before expanding to an
independent sample. Keep the exact native endgame untouched.

## Faster offline V1 continuation for rollout experiments

`fast-v1-guide.mjs` returns the deployed V1 top scoring or reroll choice
without generating tooltips, tables, descriptions or all ranked actions.
It calls the original BPIV scorer once per distinct (category, Small
Points) pair per board. For a fixed board and turn count, BPIV uses dice
only through that immediate score. The guide precomputes where each held
multiset can lead and computes its expectation once per reroll pass.
It preserves the referenced probability weights and summation order,
the original root's physical-dice subset enumeration, score-before-hold
tie order, and the final forced scoring shortcut. The V1 maximum is
in its displayed set even if V1 hides nonpositive alternatives. No
application sources or default reference-continuation behavior changed.

Run `node research/oracle-v58/fast-v1-checks.mjs` to compare the
first-action ID and Float64 BPIV against V1 across all roll stages,
and compare a conditional paired game sample. To repeat the previous
probe with the faster guide, run
`bash research/oracle-v58/run_rollout_probe.sh 6 588000 32 8 fast`.
For a deliberately exploratory larger follow-up at the same roots but
new continuation streams, run
`bash research/oracle-v58/run_rollout_probe.sh 6 588000 256 96 fast 1000000`.
The offset shifts only the continuation draws and does not change the
root nominees, gate, or held-out status of the original root games.
This is a research acceleration, not a change to the strategy or a
promised mobile runtime.

Pass the accelerated output and the original frozen file to
`node research/oracle-v58/verify-rollout-replay.mjs
research/oracle-v58/rollout-probe-results.json /tmp/fast-replay.json`
to compare every payoff and recommendation (ignoring timing). All 162
action IDs and BPIV values in the parity test matched exactly. In the
frozen replay all 288 paired rollout outcomes on 12 positions were
identical. Summed screen time on the research machine fell from about
540 seconds to 7.1 seconds; phase speedups were approximately 137× at
five to seven turns, 52× in the middle and 38× early. These runs include
fixed schedule nomination but exclude the initial V1 game generation
and the native Q cross-check. They are coarse research measurements, not
mobile service-level promises.

With 256 draws per exact-overlap position and 96 per early or middle
position on new streams at the same roots, the unchanged gate found
one of six exact improvements and accepted neither of the two exact
losses. It replaced a six-turn V1 Sixes scoring move with Choice, with
estimated +0.355 Big Points (approximate paired interval +0.209 to +0.502)
and independently exact optimal-continuation gain +0.366. Five other
exact gains remained unselected. The early estimates were +0.177 and
+0.010 and the middle estimates −0.198 and −0.083; those intervals still
spanned zero and none changed policy. Per-position evaluation with
this higher sample count took about 2.7–25.9 seconds. This is diagnostic
evidence from the same 12 roots, not an independent full-game benefit
or a proposed replacement. Timing, parity totals and expanded paired
difference histograms are frozen in `fast-v1-rollout-results.json`.

Next: test a sparse one-shot rollout override on a fresh set of full
games, retaining V1 for other moves and keeping early/middle results
separate. Record eligibility, accepted changes, sample cost and final
Big Points; don't tune the gate on the validation streams.

## Sparse rollout override on complete paired games

Run `node research/oracle-v58/rollout-one-shot.mjs 16 589500 64` for the
first held-out end-to-end rollout comparison. Each of the 16 fresh game
streams produces a V1 game, an early-only trial, and a middle-only trial.
At the first roll of turns with 24 or 20 turns remaining (early), or 16 or
12 remaining (middle), the phase may screen the first differently ranked
schedule nominee. With no nominee it may proceed to the next listed turn.
A rejected screen ends that arm's opportunity; an accepted screen changes
only that root action. The rest of the realized trajectory uses V1 even if
the intermediate board diverges. No exact-tail gain is included.

Each eligible screen uses 64 paired continuations on disjoint simulation
seed blocks, never the realized test-game innovations. Nomination and the
gate (at least +0.10 estimated Big Points and a positive approximate paired
interval lower end) are unchanged from the position probe. Realized V1
end scores and the candidate's realized branches are computed with the
same dice innovations, without conditioning analysis on acceptance.
The research guide generates the shared V1 baseline; the first three
complete game traces are validated against deployed-source V1, and any
accepted branch is replayed with actual V1 after the candidate move.
Realized gains and losses are final-score outcomes across all games, not
estimated Q differences or proofs. Different experimental batches must
use distinct simulation seed blocks as well as fresh realized seeds.

Run `node research/oracle-v58/rollout-one-shot-checks.mjs` to check trace
parity, independent draw blocks, and exactly one attempted override.
This is a sparse policy test, not a proposal to change the live app.

| Phase | Checkpoints checked | Eligible games / total | Accepted | Paired final result |
| --- | ---: | ---: | ---: | ---: |
| Early | 27 | 7/16 | 0 | All 16 tied V1 |
| Middle | 27 | 7/16 | 0 | All 16 tied V1 |

All 226 top action IDs on the first three complete V1 traces matched.
All seven eligible early estimates were negative (−0.859 to −0.063
Big Points). Middle estimates ranged from −0.250 to +0.203; three were
positive, but all seven intervals crossed zero. The p95 screen time
in this research run was 40.9 seconds early and 27.6 seconds in the
middle, including nomination and sampling. Frozen results include
every realized pair and the screening estimate and interval per tested
candidate. The final-score record is flat because the screen never
changed a move, **not** because the competing moves are equivalent.
There was no evidence to promote the approach. Do not tune the gate
on these games.

Next: extend the budgeted exact integer solver into the currently
uncovered 8–10-turn window, retaining explicit cap and timeout failures.
This gives stronger labels for a later candidate with a better way of
nominating early and middle moves. Keep those phases unchanged until
a policy produces gains on independent full-game tests.

## Budgeted exact solver for 8–10 remaining turns

`ORACLE_EXTENDED_INTEGER` is an additional research build flag for the
existing native integer solver. It allows up to ten turns and uses
448-bit unsigned magnitudes (signed only when writing root numerators)
instead of 320 bits. The prior default flag still supports one to seven.
The Bellman transition, state quotient and exact tie rules are unchanged.
Since D = 7,776 < 2^13 and the shifted payoff is at most 34 < 2^6,
even D^30 times the maximum payoff needs fewer than 396 bits; 448 bits
provides a compile-time-checked margin. The wider denominator is stored
as a decimal string and checked as a JavaScript BigInt, never converted
to a floating-point integer for comparisons.

`bash research/oracle-v58/run_extended_tail.sh --checks` verifies an exact
negative ten-turn fixture with denominator above 320 bits, a nonconstant
ten-turn fixture against native Float64, the old build's seven-turn
parity, and explicit state-limit behavior. The default probe
(`bash research/oracle-v58/run_extended_tail.sh`) samples four fresh
V1 games starting at seed 591000 at 7–10 turns left and a preselected
roll stage, using the accelerated guide for trace generation and actual
V1 for each checkpoint's reference action. The 100,000-state primary cap
and 18-second process limit are fixed. The first state-limit at each
depth gets one 400,000-state, 40-second retry; these retries are reported
separately. Timeout or exhausted states return no action values. Each
completed position is checked against the exact two-adaptive-turn
feasible bounds, and against the original integer build at seven turns
or native Float64 at eight through ten. Float64 comparison is an
arithmetic cross-check, not the proof. Neither this run nor the widened
solver changes the app or the seven-turn policy benchmark.

| Turns left | Solved at 100k | Solved after selected retry | Exact actions | Strict local gains vs V1 |
| --- | ---: | ---: | ---: | ---: |
| 7 | 4/4 | 4/4 | 62 | 2 |
| 8 | 4/4 | 4/4 | 55 | 1 |
| 9 | 2/4 | 3/4 | 91 | 0 |
| 10 | 0/4 | 1/4 | 21 | 0 |

All 62 seven-turn numerators matched the previous integer build. The
additional 167 action values passed the rational lower-bound checks and
agreed with Float64 within 2.05e-14 Big Points. The one strict gain past
seven turns was +0.00908 expected final Big Points on an eight-turn
decision to scratch Balut instead of Sixes. The widest solved position had ten turns left and
required 103,651 states; the slowest solved call in the probe was about
14.6 seconds with nine turns left. The four unresolved positions reached
the primary state cap and were not retried under the fixed retry rule.
The exact signed ten-turn fixtures also passed, independently of these
four V1 traces. Timing and coverage are not worst-case, full-game or
mobile guarantees. Frozen rows and explicit resource outcomes are in
`extended-tail-results.json`.

Next: test a sparse exact override at the eight-to-ten-turn boundary
with an explicit per-decision budget and V1 fallback, paired against
the existing seven-turn policy. Use failed states to guide faster
state compression or provable action bounds rather than silently
substituting estimates. No research policy is promoted yet.

## Sparse exact 8–10-turn extension in full games

`bash research/oracle-v58/run_extended_paired.sh` builds both native
binaries and compares three policies on eight paired full games starting
at the previously unused seed 594000. The V1 policy is unchanged.
Both exact policies use the original seven-turn solver from five to
seven turns and the independent JS solver from one to four. The
extension additionally attempts the wider integer solver on the first
decision of each turn with 8–10 turns left. On any state cap or timeout
there, or on later rolls of those same turns, it plays V1. Each native
attempt is capped at 100,000 states and a 12-second process timeout; no
selective retries. An exact tie also preserves V1. Both policies follow
V1 before their respective windows, and all arms see the same fair
dice innovations indexed by turn, roll, and die position. No policy
sees future rolls when choosing.

The integer Q comparisons are exact under **optimal** continuation.
The sparse policy itself is not globally optimal because continuation
can use V1. Realized final score deltas are estimates from paired games,
not mathematical bounds or proof of policy superiority. Identical
successful common-tail solves are reused across arms for the same
scorecard, dice, and roll stage; failures are not cached. Native solver
timings are research measurements, not user-facing latency.

`bash research/oracle-v58/run_extended_paired.sh --checks` verifies one
attempt at each new depth, normal V1 behavior on later rolls, deterministic
fallback under injected cap and timeout failures, and exact replay parity
with the same seven-turn solver when no added choices are made.

| First decision with turns left | Exact | State cap | Timeout | Strict overrides |
| --- | ---: | ---: | ---: | ---: |
| 8 | 8/8 | 0 | 0 | 3 |
| 9 | 4/8 | 4 | 0 | 2 |
| 10 | 1/8 | 7 | 0 | 0 |

All five new overrides were on decisions where V1 would reroll; the
largest exact Q advantage was +0.069 expected final Big Points under
optimal continuation. All common-tail native calls completed. The slowest
completed 8–10-turn solve took 8.51 seconds; the full benchmark took
about 341 seconds.

| Paired comparison | Mean final Big Points | Wins / ties / losses | Normal approx. 95% interval |
| --- | ---: | ---: | ---: |
| Sparse extension vs exact final seven | +1.00 | 2 / 6 / 0 | −0.48 to +2.48 |
| Sparse extension vs V1 | +1.50 | 6 / 1 / 1 | +0.22 to +2.78 |
| Exact final seven vs V1 | +0.50 | 4 / 2 / 2 | −0.78 to +1.78 |

Two pairs account for all realized extension gains (+2 and +6).
Normal intervals are descriptive and fragile at n=8; the direct
extension comparison still includes zero. This is a promising
late-game pilot, not a basis to promote the policy or claim it helps
earlier phases. See `extended-paired-results.json` for the scores,
attempt outcomes and observed timings. Its six divergences from the
original V1 trace include a downstream difference after an earlier
override. The five strict overrides are instead counted against V1
evaluated on the extension's current scorecard. Retest on independent
seeds.

Next: compress the exact memo state on the observed capped roots.
Already earned and unreachable category thresholds both have zero
future threshold increments; keep their accrued rewards separate and
test merging the two stored states. Also test masking completion flags
when their category is closed. Require root-by-root integer numerator
parity wherever the old solver finishes, then measure state-cap coverage
on the same roots before tuning a policy on fresh games.

## Exact quotient of spent category rewards

The research-only `ORACLE_COMPACT_REWARD_STATE` build flag merges
a paid category threshold and an unreachable threshold into the same
memo state. Both have zero future threshold increments on every
sequence of legal scoring actions: a paid threshold cannot pay twice,
and a physically unreachable threshold cannot become reachable after
spending a slot at or below its physical maximum. Encounters with a
live threshold still compute and pay the crossing edge before
canonicalizing the successor. Similarly, a Straight or Full House
completion bit cannot affect any future score once its category has no
open slots, so the bit is erased there. Neither change alters the legal
actions, dice distributions, Small Points phase or accrued Big Points
read from the uncompressed input. Thus equivalent states have identical
edge increments and equivalent successors, so backward induction
preserves the full Bellman value and all root action numerators.

`bash research/oracle-v58/run_compact_tail.sh --checks` checks 169 exact
action numerators against both the existing native engine and independent
JS BigInt. The fixtures explicitly cover a paid versus unreachable
threshold with the same Small Points, closed perfect versus failed
Straight, scoring that crosses a live threshold, the final qualifying
Straight score, and the explicit state cap.

`bash research/oracle-v58/run_compact_tail.sh` reconstructs the original
eight-game sparse policy's 24 first-roll roots with 8–10 turns left.
Cached decisions are not imported: it reruns the original engine at the
13 solved roots, checks exact action parity and identical divergence
from V1, and follows the original V1 fallback at the 11 recorded caps.
The compact build is tested on every identical root at 100,000 states
and a 12-second process cap. Solving an originally capped root does
not change that frozen game's later root. This is a fixed-state
comparison, not a new game-policy benchmark.

| Turns left | Previously solved | Compact solved | Identical exact action Qs on overlap | States on overlap, original → compact |
| --- | ---: | ---: | ---: | ---: |
| 8 | 8/8 | 8/8 | 209 | 380,544 → 256,657 |
| 9 | 4/8 | 7/8 | 91 | 242,166 → 185,018 |
| 10 | 1/8 | 2/8 | 35 | 93,912 → 84,216 |

Overall, the compact build solved 17/24 instead of 13/24. It visited
26.6% fewer states across the 13 positions solved by both binaries,
where all 335 integer numerators are identical. Four former caps now
solve; two of those have a strictly better action than V1 by exact Q
under optimal continuation. The other seven positions still hit the
state cap; there were no timeouts. Slowest of the four recovered solves
was about 9.11 seconds. The other phase policies and deployed app are
unchanged; these timings do not make a case for mobile use.

A separate `--cross-check` reran the first recovered root with a larger
budget for the original engine. It needed 192,555 states versus 95,971
for the compact engine; all 28 integer action numerators match. See
`compact-tail-crosscheck-results.json`.

Next: rerun the sparse extension with the compact build on independent
full games, with the same seven-turn comparison and no phase changes.
Report exact coverage separately from realized score gain. Keep the
newly solved positions as exact training or validation labels for
future earlier-phase policies rather than declaring early/midgame gains.

## Independent paired full-game retest of the compact extension

`bash research/oracle-v58/run_extended_paired.sh --compact` runs the
preselected sixteen games at seeds 597000–597015, disjoint from the
eight-game pilot and fixed-root compression study. It only changes the
8–10-turn native build to use the exact reward-state quotient. Each
policy retains the same final-seven continuation, tie preference for
V1, 100,000-state cap, 12-second timeout, and first-roll-only extension.
The same innovations are fed to all three arms. This is a fixed-policy
retest, not a budget search. Neither policy changes the deployed app.

The runner now reconciles final Big Points to the sum of all seven
category awards and the Small Points bonus for every arm in every game,
then computes paired mean deltas for each component. These are realized
contributions, not separate optimization objectives or evidence a
category is intrinsically better. It also reports rerolls and scratches
by phase and checks that the policies' decisions are identical before
their tested windows. Exact local Q advantages and sampled game scores
are reported separately.

| Paired comparison | Mean final Big Points | Wins / ties / losses | Normal approx. 95% interval |
| --- | ---: | ---: | ---: |
| Compact sparse extension vs exact final seven | −0.31 | 1 / 13 / 2 | −1.13 to +0.50 |
| Compact sparse extension vs V1 | +0.63 | 6 / 8 / 2 | −0.50 to +1.75 |
| Exact final seven vs V1 | +0.94 | 7 / 8 / 1 | −0.05 to +1.93 |

The +1.00 pilot improvement over exact final seven did **not** replicate:
the compact extension scored lower on this holdout and its interval is
inconclusive. The differences versus exact final seven arose in three
games (−5, −3, +3). Across the 16 paired results they reconcile to
−0.25 from Straight awards and −0.0625 from the Small Points bonus.
Do not promote the sparse extension. Keep the compact engine for exact
labels; its mathematical correctness is independent of this policy result.

The compact engine solved 34 of 48 new first-roll positions: 16/16 with
eight turns left, 12/16 with nine and 6/16 with ten. The remaining 14 hit
the state cap; no timeouts. All 14 strict overrides were reroll
decisions by the V1 move type, with up to +0.185 mathematically exact
action advantage under optimal continuation. This is not a guarantee of
advantage when the actual continuation immediately goes back to V1 on
later rolls. Total late scratches were 54 (V1), 56 (exact final seven) and
55 (compact sparse extension); those totals are not scratch-specific
strategy comparisons. Earlier play is identical, not improved.

`node research/oracle-v58/compact-paired-result-checks.mjs` verifies the
frozen 16-game artifact, all 48 attempt outcomes, unchanged earlier
phases and the realized score decomposition. No change to production.

Next: test committing to an exact **whole turn** when the first-roll
solve succeeds. The native solver already computes the histograms for
both remaining roll stages. Export optimal action sets for each, check
each stage against standalone roll decisions, and retain V1 on exact
ties. That removes the first-roll/within-turn continuation mismatch
without another native solve after each reroll. The later-turn
continuation is still budgeted; only a new paired benchmark can show
whether the strategy helps.

## Exact plan for later rolls of a solved turn

`ORACLE_WHOLE_TURN_PLAN` is a new opt-in research flag in the native
integer solver. At a first-roll root that finishes within budget, it
includes the exact co-optimal action sets for every possible five-die
histogram with zero or one reroll left: 252 histograms per stage. It
preserves the root's usual exact Q numerators. No plan is produced on a
cap or timeout, or when starting after the first roll.

With no rerolls, compare each legal score against the memoized stop
optimum. With one reroll, scale each score by 7,776 and compare it and
each legal hold against the existing one-roll Bellman optimum over
the stop table. All comparisons are native integer comparisons on
the same denominator and accrued offsets cancel within a stage.
The serializer asserts that no additional memo states were generated.
The JS research adapter validates completeness and legal moves, rejects
a plan reused after changing the scorecard, and preserves V1 when it
belongs to the exact optimum set. Otherwise it uses the same canonical
action-id order as the earlier research adapter. Only dice already
observed are used to look up a decision.

`bash research/oracle-v58/run_whole_turn_checks.sh` verified:

- 79 root action numerators match the ordinary compact solver, with
  identical memo state counts across three fixtures.
- All 504 later-stage action sets of a nonconstant fixture match
  standalone compact solves. In an independent cross-check, all
  numerators at 22 of those positions match JS BigInt.
- All 504 later-stage entries of a flat payoff fixture retain every
  legal tie and V1 is preserved. These entries are also the largest
  observed plan in these fixtures (81,583 bytes).
- One real scorecard with nine turns remaining produced a 12,123-byte
  table from the same 95,971 memo states. A one-state cap yields no plan.
- Four executed example turns use the plan through scoring, including
  a turn that rerolls twice; each reached later action matches the
  standalone optimum.

The table only solves the within-turn inconsistency of the sparse
extension. Later turns can still reach a budget cap or use V1, so a
policy with this table is not automatically globally optimal or
empirically better. Next: use the table in a paired full-game arm and
compare with both the first-roll-only and final-seven arms, measuring
actual score and coverage separately. No app or default solver change.

## Whole-turn continuation in paired full games

`bash research/oracle-v58/run_whole_turn_paired.sh` uses twelve
previously unused shared dice streams starting at seed 601000. Four
policies play each stream: unchanged V1; exact final seven; compact
first-roll-only extension with 8–10 turns left; and the same extension
with an exact continuation table after a successful first-roll call.
Both extended arms generate the same plan from the same first-roll
state, but only the whole-turn arm uses it later in that turn.
Compute limits are 100,000 states and a 12-second native timeout;
if the first solve fails, that turn remains V1. Successful identical
computations are reused across arms. All arms match V1 before their
respective testing window.

The whole-turn cache expires after scoring. It preserves V1 on
exact ties and records later optimal-set decisions separately from
native exact Q calls; the table supplies no Q gap for an unchosen
action, so none is imputed. The first-roll match is asserted before any
of the arms can diverge. `--checks` exercises both budget failure
paths and the cached tie path through a real full-game scorecard with
a synthetic routing fixture. The full-game outcome is a paired estimate,
not proof of a policy's superiority or a comparison of the early and
middle strategies.

| Paired comparison | Mean final Big Points | Wins / ties / losses | Normal approx. 95% interval |
| --- | ---: | ---: | ---: |
| Whole turn vs first roll only | −0.08 | 0 / 11 / 1 | −0.25 to +0.08 |
| Whole turn vs exact final seven | +0.25 | 2 / 9 / 1 | −0.30 to +0.80 |
| Whole turn vs V1 | +1.92 | 7 / 4 / 1 | +0.63 to +3.20 |
| First roll only vs exact final seven | +0.33 | 2 / 10 / 0 | −0.17 to +0.84 |
| Exact final seven vs V1 | +1.67 | 7 / 4 / 1 | +0.50 to +2.83 |

Most of the observed gain over V1 is shared by the final-seven arm.
Within-turn continuation alone changed nine reached choices in five of
the twelve games, and the only realized final-score difference against
first-roll-only was a one-point Small Points bonus loss. Neither
extension shows a reliable gain over final seven. No policy promotion.

Both extension arms solved 22 of 36 first-roll calls: 12/12 with eight
turns left, 8/12 with nine, and 2/12 with ten. The rest hit the state cap;
none timed out. The whole-turn arm then used the cached optimum 40 times,
without rerunning the solver. Its nine strict improvements over the
reached V1 action under optimal continuation were four reroll choices,
three scratch choices, and two scoring choices (stratified by V1
action type). These exact local comparisons are not realized wins.
`node research/oracle-v58/whole-turn-paired-result-checks.mjs` reconciles
the budgets, scores, and plan-use counts in the frozen artifact.

Next: keep the exact final-seven research policy as the baseline.
Audit which earlier-phase challenger nominations survive contact with
exact mixed reroll/score/scratch labels on the 8–10-turn boundary.
Measure how often each nomination rule keeps the exact optimum among
a small shortlist before doing more expensive paired rollouts in
early and middle play. Do not equate shortlist recall on later labels
with an improvement in earlier play.

## Shortlist audit against exact boundary-turn labels

`bash research/oracle-v58/run_nomination_audit.sh` preselects one
observed roll stage at each of 8, 9 and 10 turns left on eight new V1
traces (seeds 604000–604007), for 24 positions. The capped compact
integer solve supplies held-out labels, or an explicit failure, at
100,000 states and a 12-second process cap. No labels are imputed for
failures. The stage varies deterministically by seed and depth before
looking at any exact outcomes. V1's reported top action is verified on
every selected position.

The candidate rules keep V1 plus at most one or three alternatives.
They rank challengers by unrestricted production BPIV (before the
UI's action truncation), by the two-turn adaptive feasible lower bound,
or via a diversity heuristic. Diversity takes the leading BPIV and
leading feasible alternative, adds a missing move family while space
allows, then fills remaining capacity by BPIV. No exact action value
enters candidate selection. Lower bounds are checked against exact
numerators but a larger lower bound does not establish a better action.

The audit checks two distinct outcomes: whether the shortlist retains
an exact optimum (ties count) and whether it finds even one action
strictly better than V1. Residual expected Big Points regret is measured
against the exact optimum, conditional on being able to choose the
best shortlisted action. That quantity measures what a shortlist leaves
out; it does not claim that a rollout can attain it. The data are from
the late-game boundary and can justify a research candidate screen,
not a performance claim about early or middle turns.

15 of the 24 attempted positions solved exactly: 8/8 at eight turns,
6/8 at nine and 1/8 at ten. Nine hit the state cap, none timed out.
The solved positions span stages 0/1/2 rolls left (4/6/5) and
baseline reroll/score/scratch (9/5/1). There are 288 exact numerators
in the frozen artifact; V1 was strictly suboptimal at six roots.

| Rule (+ V1 baseline) | Optimal kept, one alternative | Optimal kept, three alternatives | V1 misses recovered, three alternatives |
| --- | ---: | ---: | ---: |
| BPIV | 13/15 | 14/15 | 5/6 |
| Feasible lower bound | 14/15 | 15/15 | 6/6 |
| Diversity | 13/15 | 15/15 | 6/6 |

With three alternatives, the only miss from the full BPIV ranking was
a scoring decision with 0.00380 expected Big Points regret. With one
alternative, the feasible method left one decision about 0.04960 below
the optimum. A larger slate covered it. Diversity provided no measured
advantage over feasible ranking alone here, and a single solved
baseline scratch is not evidence about scratches. Reporting misses
and regret is more informative than including V1's nine existing
optima in a hit rate alone.

Next: compare one vs three feasible nominations under the same total
simulation budget (shared random streams and a fixed withdrawal rule)
on actual midgame roots, preserving V1 when no alternative clears the
gate. Test candidate screening in a distinct experiment before any
full-game change and independently check the error against exact
boundary labels. No early/midgame uplift has been demonstrated.

## Equal-budget one-versus-three challenger screen

`node research/oracle-v58/shortlist-rollout-study.mjs` compares the top
feasible nominee with a slate of the top three feasible nominees. Both
keep V1 as the baseline and run V1 after the candidate root action.
The ranking is separate from the simulations. Screening gives each
arm up to 64 trajectories: 32 pairs for one nominee, or 16 common
streams shared by V1 and three nominees. Only the leading candidate
continues, and only if its screening mean is positive. Confirmation
uses 32 fresh paired streams per arm, and picks the challenger only
if the mean is at least +0.10 Big Points and the normal-approximation
lower endpoint exceeds zero. Budget is capped at 128 trajectories
per arm; a withdrawal spends less. Identical trajectories are reused
across arms, and confirmation seeds are disjoint from screening seeds.

This is not an exact value estimate: it estimates a forced move's
advantage under a fixed V1 continuation. Use the existing 15
exact boundary roots to check errors, and 12 new midgame decisions
(11, 14, 17 and 19 turns left, on seeds 607000–607002) for a separate
diagnostic. Each unique candidate accepted in the midgame diagnostic
then gets a 512-pair replication on another independent stream group.
No gameplay policy is changed by the study.

| Position set | One nominee: confirmed / changed | Three nominees: confirmed / changed |
| --- | ---: | ---: |
| 15 exact boundary decisions | 7 / 0 | 9 / 0 |
| 12 new midgame decisions | 6 / 1 | 6 / 1 |

The three-move slate changed the screening leader on four boundary
roots and eight midgame roots, but did not change any final choice
relative to one nominee. Both screens missed all six provable gains at
the exact boundary, even though each nominated a strictly better
screening leader on five of those six decisions. Neither accepted a
known worse move. This is a conservative diagnostic, not validation of
either gate for exact play. In the midgame each arm spent 1,152
trajectories in total (excluding the shared replication).

The sole accepted midgame move was the same in both arms: with 17
turns left, score Choice for 24 instead of Sixes for 12. The 32-pair
confirmation estimated +1.00 Big Points; the separate 512-pair test
estimated +0.85 (approximate 95% interval +0.68 to +1.02; 230 wins,
206 ties, 76 losses). This is one decision under the V1 continuation,
not an exact optimum or a measured full-game policy uplift. Rerolls,
scratches, and early play have not shown a gain in this experiment.

`node research/oracle-v58/shortlist-rollout-checks.mjs --frozen` checks
the paired budgets, independent confirmation, no override on failing
screens, and artifact totals. Next: use the cheaper one-nominee gate
in a predeclared sparse midgame scoring arm on fresh paired games.
Do not tune on the single switched position or promote before
evaluating whole games; preserve the exact final-seven tail in the
comparison. No app change.

## Sparse midgame scoring in full paired games

`bash research/oracle-v58/run_midgame_score_paired.sh` freezes 24 shared
dice streams at seeds 610000–610023. The three arms are unchanged V1,
exact final-seven, and the same exact tail plus a sparse scoring
intervention. At 19, 17, 14 or 11 turns left, the added arm can screen
only when both V1 and the leading feasible challenger would score
positive points in distinct categories. At most the first eligible
decision per game is screened, even if it is rejected. Scratch, reroll,
and early choices are not directly changed. The 64-trajectory screen,
independent 64-trajectory confirmation and gate are unchanged from the
one-nominee experiment. Rollouts use fixed V1 continuation, so any
estimated local gain must transfer to the common exact tail in the
full-game comparison; that transfer is not assumed.

Future game dice are never used in screening, and simulation seeds
are separate from the paired streams and earlier studies. The exact
tail is the same in both candidate arms (100,000 states and a 12-second
limit for each native call). Identical successful tail solves are
cached across arms. After a changed score, subsequent V1 choices are
computed from the new scorecard rather than the old trace. If there is
no scored override and no tail resource failure, the two full traces
must match. Tests include a forced scoring change, explicit no-change
parity and frozen score/phase reconciliation.

| Paired comparison | Mean final Big Points | Wins / ties / losses | Normal approx. 95% interval |
| --- | ---: | ---: | ---: |
| Midgame scoring arm vs exact final seven | 0.00 | 0 / 24 / 0 | All observed deltas zero |
| Midgame scoring arm vs V1 | +1.125 | 10 / 12 / 2 | +0.24 to +2.01 |
| Exact final seven vs V1 | +1.125 | 10 / 12 / 2 | +0.24 to +2.01 |

There were 55 eligible positive V1 scoring decisions examined before
the per-game stop, 14 screens (ten games had no suitable nominee),
six confirmations, and one accepted change. With 14 turns left the
chosen move scored Choice for 24 instead of Fours for 8. The 32-pair
confirmation under V1 continuation estimated +0.625 Big Points, but
on the realized game both exact-tail arms finished at 14 Big Points
with identical category awards. All 23 other games duplicated the
exact-tail baseline's choices; no tail budget failures occurred.
Consequently the flat scores do not establish equivalence, and all
of the measured gain over V1 is shared by the final-seven baseline.
Do not promote the sparse midgame policy.

`node research/oracle-v58/midgame-score-paired-checks.mjs --frozen`
validates the frozen result. Next: use an independent larger rollout
sample on every screened move, accepted or rejected, to quantify
whether the conservative gate misses appreciable midgame gains or
mostly filters poor candidates. This is diagnostic only; keep the
research baseline and app unchanged.

## Independent replay audit of the midgame gate

`node research/oracle-v58/midgame-gate-audit.mjs` replays every one of
the 14 frozen nominees from the 24-pair midgame trial, including
withdrawals and rejections. Each candidate and V1 are forced once
on the same observed scorecard and dice, then both use the same
deterministic V1 continuation with 512 newly seeded paired streams.
These streams do not overlap the original screening, confirmation,
full-game draws, or earlier studies. The move and the threshold
are fixed; this is not candidate reselection or a new policy run.

To keep the 14 comparisons from being interpreted as 14 separate
opportunities for a positive claim, the audit classifies a result as
positive only if a paired normal interval using a three-standard-error
multiplier lies wholly above +0.10 Big Points; negative only if it lies
wholly below −0.10. This is roughly a family-wise 95% normal criterion
over 14 comparisons, not a finite-sample certificate. Zero sampled
variance is unresolved. Both ordinary and wider intervals, the raw
integer differences, and the first-128 prefix are retained. Even a
clear result estimates a decision under V1 continuation, **not**
the Bellman optimum or transfer to a policy with an exact final seven.

| Prior gate decision | Replayed | Clearly positive | Clearly negative | Unresolved |
| --- | ---: | ---: | ---: | ---: |
| Accepted | 1 | 1 | 0 | 0 |
| Rejected after confirmation | 5 | 1 | 0 | 4 |
| Withdrew before confirmation | 8 | 0 | 6 | 2 |

The accepted Choice-for-24 over Fours-for-8 decision replicated at
+0.518 expected Big Points, with a wider interval of +0.326 to +0.709.
One rejected action also replicated: with 19 turns left, Choice for 24
instead of Fives for 10 gave +0.480 (+0.180 to +0.781 wider interval).
Its 32-pair confirmation had a positive mean of +0.531 but lacked the
precision required by the gate. None of the early withdrawals met the
positive rule; six were clearly negative. The first 128 pairs of the
new, independent streams did not yet classify the rejected gain as
positive under the wider criterion. This argues against weakening the
early withdrawal rule globally, or assuming a small increase always
resolves confirmation uncertainty.

`node research/oracle-v58/midgame-gate-audit-checks.mjs --frozen` checks
all 7,168 follow-up pairs against the frozen move identities and the
reported means and intervals. These findings are conditional simulations,
not a new full-game win. No change to the app or exact-tail baseline.

Next: prototype a targeted larger independent confirmation for initial
confirmation rejections with a positive signal, without reopening the
withdrawn cases. Measure extra runtime and false positives on exact
boundary fixtures as well as action coverage on new midgame states
before another full-game benchmark.

## Targeted extra confirmation, not a weaker initial gate

`node research/oracle-v58/targeted-confirm-study.mjs` leaves the
original withdrawal and 32-pair confirmation unchanged. An accepted
move is unchanged; a withdrawal stays withdrawn. If the initial
confirmation rejected the sole nominee but estimated at least +0.10
Big Points, a disjoint 512-pair V1-continuation batch can accept it
only if the lower endpoint at 2.58 standard errors is above +0.10.
The extra rule makes no decision from the original pairs or the
realized game dice. It is an approximate statistical check, not an
exact Q claim or an optimality certificate.

The experiment distinguishes fresh screening from replay of archived
gate records. Fresh screening runs all 15 existing exact boundary
fixtures on new dice, and 24 newly selected midgame roots
(seeds 613000–613005), with the same positive-scoring eligibility
rule in the latter. The archived replay keeps the previous gate
decisions on 15 labeled roots and all 14 original midgame nominees,
then uses a distinct simulation seed group only for triggered
follow-ups. No gate was tuned after seeing a follow-up batch.

Fresh screening triggered no extra batch or overrides: all 15 exact
boundary roots were screened, but only 3 of 24 midgame states were
eligible. Of the 21 ineligible midgame roots, 14 had no positive
V1 score and seven had a top nominee that was not a positive score.
This is no evidence about fresh false-positive rates, since no extra
batch fired there.

Replaying archived gates did exercise it. On the exact archive, three
extra batches triggered; all three retained V1. Relative to exact
optimal continuation this missed two small gains (+0.046 and +0.012)
and avoided one worse move (−0.048). Under V1 continuation one of
those mathematically preferable moves even had a negative rollout
mean, illustrating the objective mismatch. On the midgame archive,
three extra batches triggered. The rule recovered the previously
rejected Choice-for-24 over Fives-for-10 decision at +0.457 estimated
Big Points (wider interval +0.203 to +0.711). It left the old accepted
move unchanged and rejected the other two extra batches. Those extra
midgame batches took about 5.5–6.5 seconds apiece offline. Results are
retrospective on these roots, not a held-out full-game gain.

`node research/oracle-v58/targeted-confirm-checks.mjs --frozen` checks
the independent stream windows, no reopened withdrawals, and maximum
trajectory counts. Next: test choosing the highest-ranked positive
scoring alternative when studying a scoring-only intervention,
instead of skipping a scoring question whenever a reroll or scratch
ranks first overall. Compare nomination quality and coverage on
fresh states; do not broaden the acceptance gate or change the app.

## Score-only nomination coverage

`node research/oracle-v58/scoring-nomination-study.mjs` compares the
original rule (drop the scoring question if the leading overall
alternative is a reroll or scratch) with selecting the highest-ranked
positive scoring alternative. Both require V1 itself to score a
positive amount, and do not propose the same category action. A
previously eligible position keeps exactly the same nominee. Rank
comes from the two-turn feasible policy, not from later simulations.

The benchmark freezes 32 fresh midgame positions, one predetermined
observed stage per checkpoint at 19, 17, 14 and 11 turns left on eight
traces, and uses the existing 15 exact boundary fixtures for a weaker
transfer check. It applies the same one-nominee gate with the same
selective extra confirmation. All newly eligible midgame nominees are
also replayed on separate 512-pair V1-continuation streams, whether
their gate accepts them or not. Those are conditional estimates under
V1, not whole-game gains or exact midgame values.

| Position set | Old coverage | Score-only coverage | Newly screened with evidence of a gain |
| --- | ---: | ---: | ---: |
| 15 exact boundary fixtures | 1 | 5 | 0 |
| 32 independent midgame roots | 3 | 7 | 0 |

All five nominees on the boundary were mathematically worse than V1
by −0.369 to −1.761 expected Big Points, including the four added
nominees. In the midgame, the four added nominees averaged −0.484,
−1.549, −0.301 and −1.066 on their separate paired V1-continuation
replays. Three met the wider negative criterion; one was unresolved.
The gate accepted no move and escalated none. Broader coverage here
mostly surfaced worse moves, so do not adopt the broader scoring
nomination or relax the gate. Scratch and reroll choices are
deliberately outside this study.

`node research/oracle-v58/scoring-nomination-checks.mjs --frozen` checks
coverage, nominee invariance and replay counts. Next: move beyond the
scoring-only candidate family. Build a separate scratch diagnostic
that compares V1's category choice with legal scratches, verifies
ranking against exact late labels, and measures conditional estimates
on independent earlier roots before considering another game policy.
No app change.

## Scratch-category diagnostic across phases

`bash research/oracle-v58/run_scratch_audit.sh` isolates the question
"which category should be scratched?" from whether a scratch is the
best move at all. It selects eight early, eight middle, and four at each
of 8–10 turns left from previously unused V1 traces starting at seed
620000. Eligibility requires no rolls left, V1 already scoring zero,
and at least two legal scratch categories. The first eligible state per
game and stratum is used, before calculating scores for the candidates.

The two-turn feasible schedule orders only the legal zero-score moves.
For exact roots the audit separately records the best scratch, the best
unrestricted action, V1's scratch regret, and the feasible winner's and
alternate's gains over V1. For earlier roots it samples the leading
non-V1 scratch even if the schedule would keep V1, at 512 paired
V1-continuation simulations with independently seeded streams. An
interval beyond ±0.10 under the three-standard-error rule is marked
positive or negative; this is a descriptive heuristic, not a proved
multiple-comparison guarantee for this new collection. These samples
do not assert optimality or change any action.

| Stratum | Exact coverage or independent replay | Main finding |
| --- | --- | --- |
| 8–10 turns left | 9/12 solved (4/4, 4/4, 1/4) | V1 chose the best scratch on all nine; the best unrestricted action scored positive on four |
| Early | 8 × 512 paired simulations | Alternate scratch mean −0.647 across roots; five clearly negative, three unresolved |
| Middle | 8 × 512 paired simulations | Alternate scratch mean −0.230 across roots; one clearly negative, seven unresolved |

All nine rated boundary alternatives were strictly worse among
scratches, with no alteration of the solved V1 choices by either
exact values or the feasible ranking. The only strict feasible
switch among the unsolved boundary roots remains unlabeled.
The lower-bound ranking itself preferred switching on five early
roots and one middle root, but every one of those six switches
had a negative point estimate and two were clearly negative.
Do not promote a scratch-category switch based on that ranking.
These are conditional samples on V1 scratch situations, not a
claim that V1 scratches optimally in general.

`node research/oracle-v58/scratch-audit-checks.mjs --frozen` checks
legality, the action-family distinction and saved sampling counts.
Next: investigate **whether** to scratch, not just where. Build a
separate scratch-versus-positive-score diagnostic with the four known
exact misses and additional labeled roots, then consider earlier
simulations before another whole-game intervention. No app change.

### Scratch versus positive scoring, with no rerolls left

`bash research/oracle-v58/run_scratch_score_contrast.sh` replays the
previous 12 boundary positions, then labels 24 fresh mixed-action
positions from V1 traces starting at seed 630000. Each fresh stratum
takes the first four eligible roots per V1 action family and turn
count (8, 9, 10); it is deliberately balanced, not representative
of how often V1 scratches. A mixed position has at least one legal
zero and one legal positive action, with no rerolls left. The compact
integer solver uses a 100,000-state/12-second budget with no numerical
fallback. Unsolved rows receive no exact label.

The diagnostic distinguishes the exact gap between the two best action
families, V1's exact regret over all eligible actions, and the gain or
loss of the *specific* challenger selected by the two-turn feasible
ranking. A family can be correct even if its nominee is worse than V1.
The screen chooses a different family only when its best feasible
lower bound exceeds the other family's, keeping V1 on ties. The
screen is an audit of a heuristic, not a certificate.

| Cohort | Solved | Exact different-family optima | Strict screen switches on solved rows |
| --- | ---: | --- | --- |
| Archived V1 scratch | 9/12 | 4 scratch → positive, +0.067 to +0.399 BP | 1 gain, no losses |
| Fresh V1 scratch | 10/12 | 4 scratch → positive, +0.086 to +0.373 BP | 4 gains, no losses |
| Fresh V1 positive | 8/12 | 0 positive → scratch | No switches |

The highest feasible positive nominee was also globally exact-optimal
on all eight solved scratch-to-positive opportunities. But the screen
missed three archived wins, and six fresh roots hit the state cap; zero
observed losses does not certify the gate. There is no evidence for a
positive-to-scratch intervention. Next: lock a scratch-to-positive-only
gate, take previously unused 8–10-turn position seeds, measure gate
precision and exact regret before trying a full-game intervention. Do
not recycle these discovery positions to count a validation gain.
`node research/oracle-v58/scratch-score-contrast-checks.mjs --frozen`
validates the family comparisons, directed candidate gains and counts.
No app change.

### Frozen one-way scratch-to-positive gate, independent holdout

`bash research/oracle-v58/run_scratch_score_holdout.sh` validates the
locked gate on eight previously unused mixed V1-scratch positions per
turn count (8, 9, 10; from seed 640000). The gate only considers no-rolls
V1 scratches. It switches to the highest-ranked positive score exactly
when its two-turn feasible value strictly exceeds the best feasible
scratch. It leaves scoring, rerolls and out-of-window states alone.
Screen decisions are frozen before labeling; no exact label or replay
sets the margin threshold. Exact integer labels use the same
100,000-state and 12-second budgets as the discovery run. The data are
conditional on the sampling rule; they cannot give a whole-game lift
or certify the gate on new positions.

| Turns left | Solved | Exact scratch → score opportunities | Frozen gate |
| --- | ---: | ---: | --- |
| 8 | 8/8 | 0 | No switches |
| 9 | 8/8 | 3 | One +0.355 BP switch; missed +0.142 and +0.149 |
| 10 | 3/8 | 0 among the solved | No switches, including the five capped rows |

The top feasible positive nominee was globally exact-optimal in all
three opportunities. The gate captured 1 of 3 opportunities and made
only one switch, with no observed loss. On all 19 solved roots,
mean exact regret versus the unrestricted optimum declined from
0.0429 to 0.0242 BP (a reduction of 0.0187); this is a conditional
position-level result only. The five 10-turn roots that hit the cap
kept V1 and remain unlabeled.

The low trigger rate and the single validation switch do not justify
promotion. Next: keep this gate locked and try the paired full-game
benchmark against the identical exact-seven policy, counting switches
and reporting the unconditional lift separately from any diagnostic on
triggered games. Compare to V1 as a secondary reference. Do not select
whole-game seeds based on whether the gate triggered.
`node research/oracle-v58/scratch-score-holdout-checks.mjs --frozen`
validates the frozen rule, disjoint seeds and exact regret accounting.
No app change.

### Frozen scratch-to-positive gate, paired whole games

`bash research/oracle-v58/run_scratch_score_paired.sh` compares the
unchanged rule against the same seven-turn exact policy in 48 games
(seeds 650000–650047), without selecting for scratches or gate
activation. V1 is a secondary reference. All arms use the same
deterministic dice innovations; the two exact-tail arms share cached
successful solves on identical states. A research-only callback allows
the frozen rule to change only no-rolls scratches with 8–10 turns
remaining. The existing middle-game positive-to-positive callback
retains its previous protections. The primary metric is the paired
final Big Points difference over all 48 games. Triggered-only totals
are descriptive, not the policy's average value.

| Paired comparison | Mean final Big Points | Wins / ties / losses | Approximate 95% interval |
| --- | ---: | ---: | --- |
| Frozen gate vs exact final seven | 0.000 | 0 / 48 / 0 | All observed deltas zero |
| Exact final seven vs V1 | −0.021 | 12 / 25 / 11 | −0.631 to +0.590 |
| Frozen gate vs V1 | −0.021 | 12 / 25 / 11 | −0.631 to +0.590 |

The gate considered 40 mixed states and changed a scratch to positive
scoring in four games (one at eight turns, three at nine). Each changed
game tied the exact-tail control, including every category award and the
small-points bonus. No exact-tail decision hit a resource limit. This
larger holdout does not reproduce the earlier 24-game +1.125 BP estimate
for the exact tail; it does not invalidate exact action optimality under
the final-score objective. It also supplies no whole-game justification
for the scratch gate. Keep it research-only.

Next: test a separate final-reroll decision family on unused roots,
distinguishing which dice to reroll from whether rerolling at all is
better than immediately scoring. Start with exact 8–10-turn labels
before returning to earlier phase estimates. No app change.

`node research/oracle-v58/scratch-score-paired-checks.mjs --frozen`
validates the exercised branch, seed accounting and paired totals.

### Last reroll: change the hold, or stop rolling?

`bash research/oracle-v58/run_last_reroll_audit.sh` selects four
previously unused V1 reroll roots and four V1 stop-and-score roots
per turn count (8–10 remaining). Each root has one reroll available.
Selection uses the V1 trace and its action type, before feasible or
exact evaluation. This stratified sample intentionally does not track
how often either family occurs in games. The compact integer solver
uses the existing 100,000-state and 12-second per-root caps.

The exact audit separates regret within V1's family from regret due
to choosing the wrong family. It also values the best candidate in
each family under the two-turn feasible schedule; a correct family
does not guarantee a good candidate. The strict feasible comparison
between the best candidate lower bounds is a diagnostic only, never
a proof of the family's optimality.

| Turns left | Exact V1 reroll roots | Exact V1 score roots | V1 family was strictly better | Better hold within the reroll family |
| --- | ---: | ---: | ---: | ---: |
| 8 | 4/4 | 4/4 | 8/8 | 3 |
| 9 | 0/4 | 4/4 | 4/4 | No reroll roots solved |
| 10 | 1/4 | 0/4 | 1/1 | 0 |

All 13 solved roots agreed with V1 on whether to reroll, but three
distinct 8-turn reroll roots preferred a different hold by +0.052,
+0.112 and +0.253 expected BP. The best feasible hold was globally
optimal in all five solved V1-reroll roots and was the actual V1 hold
in the two remaining cases. The feasible family screen did not favor
a different family on any root, including the 11 that hit the cap.
This is a small discovery sample, not a population-wide validation;
the 9–10-turn hold coverage is especially weak.

Next: validate the two-turn feasible *hold* nominee on independent
8-turn last-reroll positions, keeping V1's reroll-versus-score decision
fixed. Grade every changed hold against exact values. Measure any
losses before considering whole-game use. Keep 9–10-turn coverage
separate; the current capped sample does not support a policy there.
`node research/oracle-v58/last-reroll-audit-checks.mjs --frozen` checks
family labels, regret identities and sampled strata. No app change.

### Frozen last-hold gate, independent eight-turn holdout

`bash research/oracle-v58/run_last_hold_holdout.sh` selects the first
20 unused V1 reroll roots at eight turns remaining and one reroll
available, starting from seed 670000. It preserves V1's family
decision. The locked rule picks a different hold only if that hold
has a strictly larger two-turn feasible value than V1's hold; on
ties it stays with V1. Eligibility and candidates are frozen before
exact labeling at 100,000 states and 12 seconds per root. There is
no seed selection by gate activation or exact solve outcome.

All 20 roots solved exactly. The gate changed four holds and all four
were better than V1 under optimal continuation: +0.0368, +0.0400,
+0.0717 and +0.0635 expected BP. Two switches reached the global
optimum. Seven roots had a better hold than V1, so the gate missed
three hold improvements. On two roots the global optimum was immediate
scoring, which is intentionally outside this rule. Mean exact regret
across the 20 roots fell from 0.03675 to 0.02616 BP. This is a
position-level gain of 0.01060 BP, not a game-level effect or a
guarantee on other states.

Next: test the actual continuation rather than assuming it is optimal
from the chosen hold. Expose exact category/score continuation values
for the last roll, enumerate its outcomes with multiplicities, and
grade both holds while forcing V1's final scoring decision before the
common exact seven-turn tail. Compare with the known optimal-scoring
values before spending on whole games. No app change.

`node research/oracle-v58/last-hold-holdout-checks.mjs --frozen` checks
the rule, seed separation, and exact regret identities.

### Last-hold gain with V1's final scoring decision fixed

`bash research/oracle-v58/run_last_hold_continuation.sh` replays the
four changed roots from the frozen eight-turn holdout. The opt-in
native build exports one exact seven-turn continuation value per
legal category/score pair. It uses the already solved successor
states, retains the accrued payoff (including the signed offset) and
checks that the export adds no memo entries. Other builds and callers
do not request the table. The JS audit enumerates *ordered* dice
outcomes so probabilities and V1's actual input order are preserved.
It computes two integer expected payoffs per hold: optimal scoring
after the last reroll and V1 scoring under the identical exact
seven-turn continuation. The optimal payoffs match the native
root-action numerators exactly for both holds on all four roots.

| Root seed | Gain with optimal scoring (BP) | Gain with V1 scoring (BP) |
| --- | ---: | ---: |
| 670001 | +0.0368 | +0.0507 |
| 670003 | +0.0400 | +0.0554 |
| 670007 | +0.0717 | +0.0604 |
| 670014 | +0.0635 | +0.0179 |

All four gains survived the actual handoff to V1 scoring. They are
conditional expectations for the same four previously triggered roots,
not new positions or whole-game gains. If the locked rule were measured
over the original 20 roots, the local mean under this continuation
would be +0.00922 BP (the other 16 roots did not change).
Next: benchmark the unchanged eight-turn hold-only gate on 48 new
whole games with identical dice and exact-seven control. Keep the final
scoring policy fixed and report the unconditional difference separate
from the subset with changed holds. No app change.

`node research/oracle-v58/last-hold-continuation-checks.mjs --frozen`
checks multiplicities, parity, and exact gain accounting.

### Frozen last-hold gate, paired whole games

`bash research/oracle-v58/run_last_hold_paired.sh` selects 48 new
whole games (seeds 680000–680047), independent of the exact-label
fixtures and without selecting on gate activation. A separate
research callback tests the unchanged hold-only gate at exactly eight
turns remaining and one reroll available. The final score after that
roll is still chosen by V1. Both arms use the same seven-turn exact
tail, retain V1 on exact ties, and share successful results on
identical scorecards/dice. V1 alone is a secondary reference. The
primary outcome is the paired final Big Points difference over all
48 games; the triggered subset and category awards are descriptive.

| Paired comparison | Mean final Big Points | Wins / ties / losses | Approximate 95% interval |
| --- | ---: | ---: | --- |
| Frozen hold gate vs exact final seven | +0.0208 | 1 / 47 / 0 | −0.0200 to +0.0617 |
| Exact final seven vs V1 | +0.9375 | 21 / 23 / 4 | +0.350 to +1.525 |
| Frozen hold gate vs V1 | +0.9583 | 22 / 22 / 4 | +0.372 to +1.545 |

The gate checked 40 eligible roots and changed nine games. Eight
changed games tied in every award; one earned +1 from the Small
Points bonus. Neither exact-tail arm hit a resource limit. The hold
gate's observed lift is one realized point and is not statistically
settled; most of the gap versus V1 was attributable to the common
exact tail. This separate holdout does not settle the earlier mixed
estimates for the exact tail either.

Next: reconstruct the nine switched roots from their V1 seed prefixes
and enumerate continuations with the real V1 score and exact-seven
handoff. Assign zero change to the other 39 games. The mean of those
conditional expectations estimates the frozen gate's effect on the
same pre-gate distribution without the particular post-gate dice
noise; report harmful roots and any unlabelled switches rather than
assuming the one realized win generalizes. No app change.

`node research/oracle-v58/last-hold-paired-checks.mjs --frozen` checks
first divergence, V1 score handoff, phase isolation and paired totals.

### Last-hold whole-game holdout with post-gate dice integrated out

`bash research/oracle-v58/run_last_hold_conditional.sh` reconstructs
the identical V1 prefix on all nine switched seeds and checks that
each gate decision matches the frozen benchmark. The other 39 seeds
remain in the estimate. For each changed hold it integrates all ordered last-roll
outcomes, using V1 scoring and the exact seven-turn continuation.
It also verifies the alternative optimal scoring calculation against
the native hold Q numerators. Inactive seeds have an exact zero
increment because both policies take the same action. Capped
switched roots would be reported as unlabeled, not imputed as zero.

This is the expectation conditional on the sampled pre-gate rolls,
not a new independent sample and not a proof over all future games.
It removes the variance of the realized post-gate dice from the
policy comparison, but leaves variation across pre-gate states. The
target continuation is mathematically exact under the game objective;
no claim is made about deployments or arbitrary solver fallback.

All nine switches solved under the existing cap. With V1 scoring and
the common exact tail, all nine gain in exact conditional expectation
(range +0.00021 to +0.05789 BP). Including the 39 unchanged seeds, the
post-roll-integrated estimate is **+0.00590 expected BP per game**
(normal approximation +0.00149 to +0.01030 across sampled prefixes).
The realized comparison on these same seeds was +0.02083. The
positive conditional signal is modest and applies only to this
frozen late-game rule and its continuation, not a population-wide
guarantee.

One root (680014) is instructive: the nominee loses −0.00933 BP if
both holds use optimal scoring immediately, but gains +0.00021 BP
when both use V1 scoring. This is why labels must match the
continuation being judged. The other eight improve under either
scorer. Keep the app unchanged.

Next: apply the same fixed-scorer decomposition before the exact-tail
boundary, starting with distinct early and midgame *last-reroll*
samples. Integrate the immediate dice exactly and estimate the longer
continuation under V1 with paired innovations by grouping identical
category/score successors; distinguish any estimated improvement from
the exact labels above. `node research/oracle-v58/last-hold-conditional-checks.mjs
--frozen` checks seed reconstruction, outcome accounting, and the
unconditional rational mean.

### Earlier last rerolls: integrate the immediate scoring transition

`node research/oracle-v58/earlier-last-hold.mjs` takes the first
12 eligible V1 last-reroll roots at 22 turns remaining and 12 at
16 turns, on distinct new seed ranges. It proposes the same strict
two-turn-feasible hold override without changing V1's reroll-or-score
choice. For each changed hold, all ordered immediate dice outcomes are
enumerated under the real V1 final scoring decision. Identical
category/score successors are grouped with integer probability mass
out of 7776. Shared mass cancels exactly because both sides use the
same scorecard continuation.

Starting next turn, the weighted differences are estimated over 256
independent paired future dice streams per changed root, using the
parity-tested fast V1 implementation for all subsequent actions.
This integrates out the current final-roll noise, not the rest of the
game. Root intervals use three standard errors and are described as
positive/negative only past ±0.10 BP; the heuristic is not an exact
test or a guarantee across comparisons. The sample is conditional on
V1 last reroll and is not an estimate of lift per full game.

| Phase | Eligible / changed | Estimated BP for the changed hold | Approximate three-SE interval |
| --- | ---: | ---: | --- |
| Early (22 turns) | 12 / 1 | −0.157 | −0.261 to −0.053 |
| Middle (16 turns) | 12 / 1 | −0.434 | −0.639 to −0.229 |

The early hold did not clear the prespecified negative threshold of
−0.10 across the full interval; the middle hold did. Averaging the
changed hold and 11 exact no-change values per phase gives −0.013
and −0.036 BP per *eligible root* in these two samples. The feasible
margin was positive for both overrides (+0.005 and +0.086), so neither
margin is evidence of a true gain under V1's future play. Do not extend
the late-game gate to these phases.

Next: expose category/score continuation values of the two-turn feasible
model and quantify whether those two reversals stem mainly from a
different final scoring choice or different valuations of the resulting
scorecards. Keep the two archived holds fixed; independently confirm any
new candidate before changing a research policy. No app change.

`node research/oracle-v58/earlier-last-hold-checks.mjs --frozen` checks
successor mass cancellation, sampling and paired suffix accounting.

### Why two early and middle hold rankings reversed

`node research/oracle-v58/earlier-hold-decompose.mjs` fixes both
archived hold pairs. The feasible evaluator has an opt-in
category/score value export for a single remaining reroll. The export
reuses already computed future values and leaves default action
numerators unchanged. Enumerating all ordered final rolls recovers
the original feasible hold Qs exactly, then replaces model-optimal
scoring with V1 scoring while retaining the same feasible values for
the resulting scorecard. Finally it replaces those downstream
values with a new 256 paired V1 continuation sample. This separates
the exact difference due to the scorer within the model from the
estimated difference due to the longer continuation. The two
archived roots are a diagnostic, not a phase-wide calibration set.

| Phase | Original feasible margin | With V1 scoring, same model | Independent V1 continuation | Downstream shift |
| --- | ---: | ---: | ---: | ---: |
| Early | +0.0054 | −0.0034 | −0.1003 | −0.0968 |
| Middle | +0.0859 | +0.1067 | −0.3527 | −0.4594 |

Changing just the final scorer flips the tiny early feasible
margin but explains only −0.0088 BP. In the midgame root that
change makes the flawed margin **more** positive (+0.0208 BP).
The larger discrepancy in both roots is downstream scorecard
valuation. Independent replays remained negative in both; only
the middle root clears the prespecified −0.10 margin over its
whole approximate three-SE interval (−0.570 to −0.136). These
are empirical downstream differences under V1, not errors
relative to the mathematically optimal continuation.

Next: test a downstream-matched reroll shortlist (V1 plus up to
three two-turn feasible holds). Share sampled future innovations
across distinct scored successors, rank holds under fixed V1
scoring, and independently confirm a challenger on unused
streams before allowing a change. Use new early/middle roots
rather than the two debug cases to judge lift. No app change.

`node research/oracle-v58/earlier-hold-decompose-checks.mjs --frozen`
validates unchanged default values, score-table scaling, and the
decomposition algebra.

### Downstream-matched shortlist for early and middle last rerolls

`bash research/oracle-v58/run_earlier_hold_shortlist.sh` selects six
fresh V1 last-reroll roots per phase (22 and 16 turns remaining,
distinct seed ranges starting 700000 and 701000). Each slate includes
the three highest two-turn-feasible holds other than V1 when available.
The model is only used to shortlist: it need not prefer the challenger
to V1. V1's final scoring decision is fixed and its immediate dice
distribution is integrated exactly. Identical successor cards are
valued once per shared future innovation in the 64-stream screen.

Only the best sampled candidate can continue, if it gains at least
0.10 estimated BP and its normal 95% lower endpoint is positive.
A separate 256-stream batch must have its three-standard-error lower
endpoint above +0.10 to override V1. All pools are disjoint by
position and stage. These are estimated V1-continuation values, not
optimal-action certificates or whole-game gains.

Across 12 held-out roots (36 alternatives), no candidate met the
screening bar, so no confirmation was invoked and V1 was retained
on every root. The best estimates were +0.030 BP early and +0.063
BP in midgame; the other 34 alternatives had negative point estimates.
Across the 12 roots, 15–25 distinct scored successors were simulated
per shared dice stream. This result rules out promotion of this
shortlist policy, not stronger holds outside the shortlist.

Next: diagnose the candidate bottleneck by comparing the three-hold
slate with **every legal hold** on new, paired early and middle roots.
Reuse each scored successor within the simulation and use independent
trials for any apparent gain; track whether wider coverage exposes
positive actions or merely inflates the largest screening estimate.
Do not promote this gate on screening alone. No app change.

`node research/oracle-v58/earlier-hold-shortlist-checks.mjs --frozen`
validates shared-value parity and frozen acceptance rules.

### Is the three-hold shortlist missing early or middle improvements?

`bash research/oracle-v58/run_earlier_hold_all.sh` uses six new
eligible roots at 22 turns and six at 16 (seed ranges 710000 and
711000). At each root the restricted slate is a strict subset of the
full legal hold enumeration, independently checked against the game
logic's low-level dice subset generator. V1's displayed recommendation
list is truncated and is not the ground truth for legal moves.
The immediate V1 score remains fixed, and the same 64 continuation
streams and exact successor probabilities value both slates.
Both arms use the prior screening and 256-stream independent
confirmation thresholds. If they nominate the same candidate, it is
confirmed only once. The wider arm spends more on distinct successor
states; this is a coverage test, not an equal-compute comparison.

Across the 12 tested positions the full slate screened 196 alternatives
instead of 36. It produced a larger point estimate on three midgame
roots, but no additional nomination. One newly covered hold reached
+0.102 BP in screening, with a lower endpoint of −0.194, so it did
not qualify. Both arms nominated the same early and middle candidates:
+0.287 and +0.162 in the screen fell to −0.044 and +0.074 in the
independent replays. Neither passed confirmation. Both arms kept V1
in every position. A larger slate did not improve this policy.

Next: set the early/middle last-reroll rule aside and return to score
category selection without any rerolls left. Compare every legal
positive score against the same V1 incumbent and shared suffix
innovations on new early/middle roots; keep zero-score actions outside
this test to isolate category choice. Require independent confirmation
before allowing a change. No app change.

`node research/oracle-v58/earlier-hold-all-checks.mjs --frozen` checks
the full action set, exact nesting and separate confirmation pools.

### All positive score categories at early and middle final rolls

`bash research/oracle-v58/run_earlier_positive_scores.sh` selects
ten new V1 positive-score positions per phase (22 and 16 turns
remaining; seed ranges 720000 and 721000). Every root has no rerolls
and at least two legal positive categories. This intentionally
excludes scratches and forced categories; it is not representative
of every scoring decision. Each alternative has one deterministic
successor. The evaluator shares 64 V1 continuation streams across
all categories, then reruns only the selected challenger with 256
new streams using the previously frozen thresholds.

| Phase | Roots | Legal alternatives | Nominated / accepted |
| --- | ---: | ---: | ---: |
| Early | 10 | 19 | 0 / 0 |
| Middle | 10 | 13 | 1 / 0 |

No candidate met the independent confirmation bar. The middle
nominee, Sixes:6 instead of Fours:4, moved from +0.297 BP in
screening to +0.070 in confirmation (three-SE interval −0.203 to
+0.344). Another middle alternative also screened +0.297 but did
not meet the positive lower-endpoint requirement. This is a
negative test of the policy, not proof that V1's categories are
always optimal. All choices remain unchanged.

Next: target a distinct late-midgame category-pressure stratum with
11–14 turns left: two positive alternatives, at least one move
immediately crossing a category's Big Points threshold, and an
alternative without an immediate threshold gain. Use shared future
innovations to see whether V1 misprices banked points versus
retaining options. Keep that targeted sample separate from
phase-wide performance. No app change.

`node research/oracle-v58/earlier-positive-scores-checks.mjs --frozen`
validates the full positive action sets, exact deterministic
successors and independent confirmation.

### Immediate category threshold versus leaving points unbanked

`node research/oracle-v58/threshold-score-audit.mjs` takes the
first eight eligible V1 bank roots and eight eligible V1 defer roots
with 11–14 turns left and no rerolls (unused seeds from 730000).
In each root both families have a legal positive score. Banking
means an immediate gain in that category's Big Points; deferring
means no immediate category gain. Small Points bonus is separate,
and the fixed per-Balut award is not treated as crossing a threshold.
A defer move need not literally preserve every later option.
All opposite-family positive scores share the 64 future streams;
the same independent 256-stream confirmation is available if any
passes screening. The balanced design cannot estimate how frequently
V1 banks in the game.

| V1 family | Roots | Opposite-family options | Nominated / accepted |
| --- | ---: | ---: | ---: |
| Banks | 8 | 14 | 0 / 0 |
| Defers | 8 | 8 | 0 / 0 |

When V1 deferred, every immediate-bank candidate screened negative.
When V1 banked, the best defer candidate estimated +0.344 BP in one
root, but its normal lower endpoint did not clear zero. No candidate
advanced. This neither confirms that banking is always right nor
justifies an override on these roots. Keep both families unchanged.

Next: pursue more exact labels instead of another nearby heuristic
screen. Add opt-in eleven-turn native support, verify wide-integer
and bridge invariants against the current 8–10-turn build, then
measure capped coverage on unused 11-turn no-reroll roots. Report
capped roots without an exact label. No app change.

`node research/oracle-v58/threshold-score-audit-checks.mjs --frozen`
validates family labels and decomposition/accounting.

### Eleven-turn integer frontier (opt-in)

`bash research/oracle-v58/run_eleven_turn_frontier.sh` builds an
experimental eleven-turn solver with the same exact recurrence and
seven 64-bit limbs. The conservative bound remains valid:
435 of 448 bits (13 × 3 × 11 + 6) for the shifted payoff at the
largest supported internal denominator. The existing seven- and
ten-turn builds are unchanged. The JavaScript bridge permits the
new horizon explicitly and still checks the exact denominator,
legal action set, and independent action bounds.

Five previously solved 8–10-turn fixtures compare every integer
numerator and state count against the existing ten-turn binary. A
separate eleven-turn constant-payoff check uses a scorecard whose
category awards are impossible and whose maximum remaining Small
Points is 280; its value must be exactly −2 for every legal move.
Eight unused live V1 no-reroll roots use a 100,000-state first
attempt and a 250,000-state retry, each capped at 20 seconds.
Resource-limited rows carry no exact action value or rank.

One of eight eleven-turn roots solved at 100,000 states. All
other first attempts hit the state cap. Three more solved in the
larger run, while four timed out at its 20-second wall budget.
The solved roots visited 38,194–178,245 states. In seed 740006,
the exact optimum is Choice:24 instead of V1's Straight:0
(+0.16652 expected final BP). V1 was already exact-optimal at
the other three solved roots. No statement about optimality
extends to the four unresolved roots. Wall-budget outcomes can
vary under worker contention; exact numerators on solved roots
are deterministic.

The overlap check matched all 20 exact action numerators and each
state count. The independent −2 fixture and its tiny-cap failure
path both passed. The wider research build is not an eleven-turn
guarantee and does not change the app.

Next: profile and test a constant-stop-table fast path. If every
final dice histogram has the same exact stop value, the two
reroll passes cannot improve it and the same value scales by
7776³ before the first roll. Verify identical integer numerators
and state counts before measuring latency and whether the four
timed-out roots become reachable at the same budget.

`node research/oracle-v58/eleven-turn-frontier-checks.mjs --frozen`
validates the artifact; the shell runner tests the native fixture.

### Exact constant-stop-table shortcut

`bash research/oracle-v58/run_constant_stop_frontier.sh` builds an
eleven-turn integer reference and an opt-in variant. If the best
stop value is exactly equal across all 252 dice histograms in a
memoized state, any hold has that same value in expectation.
The two optional rerolls and initial roll each scale the integer
numerator by 7776. The optimized solver scales directly rather
than performing the two reroll passes and the first-roll sum.
It still computes all successor stop values and memoizes the
same state. No root action is removed from the output.

On eight archived eleven-turn roots, both builds use 250,000
states and a 20-second wall budget. Run order alternates and
two workers are used; wall-clock figures are descriptive only.
Every jointly solved root must match every action numerator and
state count. The independent all-dead scorecard tests the
shortcut at zero, one and two rerolls available, including the
signed accrued value of −2. The optional constant-state count
is separate from action values.

Both builds solved the same five roots, with identical state
counts and all 20 exact action numerators. Both timed out on
the other three. Only 53–56 states per solved root took the
shortcut, out of 38,194–206,887. Aggregate matched solver time
was 65.35 seconds reference versus 64.74 optimized; two roots
were slower and three faster. This does not establish a useful
speed gain or increased coverage. Keep the shortcut opt-in.

Both builds now also solve seed 740001 (previously at its wall
limit), where a Balut scratch beats V1's Straight scratch by
+0.000910 expected BP. This is a new exact label from the retest,
not coverage contributed by the optimization.

Next: replace the overlapping hold-to-outcome sums in each
reroll pass with a shared bottom-up dice histogram lattice.
The exact ordered-roll sum for a held histogram is the sum of
the six successor sums obtained by adding each possible face;
the five-dice leaves are the previous table. Multiply each
hold sum by the same denominator scale as the reference.
This targets the hot path in all states, rather than only
rare constant ones. Verify bit-for-bit root parity before
claiming a speedup. No app change.

`node research/oracle-v58/constant-stop-frontier-checks.mjs --frozen`
validates counts, archived parity and exact numerator agreement.

### Shared exact hold sums on the dice histogram lattice

`bash research/oracle-v58/run_hold_lattice_frontier.sh` builds an
eleven-turn integer reference and an opt-in lattice variant. Let
the previous-stage value at each five-die histogram be a leaf.
For a smaller held histogram, its unscaled continuation sum is
the sum of the six values obtained by adding one face. By induction
each leaf is counted once for every ordered completion, exactly
matching the original multinomial weights. The code then applies
the original factor of 6 to the power of the held-dice count,
so the denominator remains 7776 per reroll. The set of legal
holds, stop actions, state quotient and tie rules are unchanged.

Each pass now reuses the 210 partial sums via 1,260 child references
rather than traversing 4,116 distinct hold-to-outcome entries.
The native check compares all 210 hold sums over four tables
(zero, constant, point mass and mixed high-limb integers). The
independent negative-payoff fixture checks all roll counts.
The paired eleven-turn frontier run uses the same archived
roots and capped budgets, alternates build order, and checks
bit-for-bit numerators and state counts on every overlap.

| Build | Exact under the cap | Timeouts | State cap |
| --- | ---: | ---: | ---: |
| Reference | 5/8 | 3 | 0 |
| Lattice | 6/8 | 0 | 2 |

On the five jointly solved roots all 20 exact numerators and
state counts matched. Matched aggregate solver time fell from
68.12 to 35.18 seconds (1.94×); individual ratios ranged
1.86×–2.03×. This is measured in the paired research environment,
not app latency. The newly solved seed 740007 used 241,354 states
and favors Choice:22 over V1 Fives:10 by +0.01943 expected final BP.
The remaining two roots hit the state cap, rather than producing
partial values. No fallback is called exact.

Next: validate unchanged lattice behavior and coverage on unused
11-turn scorecards at the first roll and the last-reroll decision,
where there are more live actions than in the no-reroll cohort.
Continue to compare with the original build wherever it finishes,
and benchmark elapsed time and resource failures separately.
No app change.

`bash research/oracle-v58/run_hold_lattice_parity.sh` separately
agrees on all five root numerators for seed 740007 once the
reference receives 45 seconds. Two nonconstant eight-turn
fixtures with one and two rerolls also matched all 42 root
numerators and state counts. The paired benchmark and targeted
parity checks are separate artifacts.

### Eleven-turn frontier with live rerolls

`bash research/oracle-v58/run_eleven_turn_reroll_frontier.sh` replays
unused V1 dice streams and takes the first four eligible scorecards
at each live roll count, before inspecting any exact result.
Separate seed ranges start at 751000 for one reroll and 750000 for
two. The real V1 recommendation verifies every collected action.
The two builds alternate order within each stratum under the same
250,000-state and 20-second caps. The native bridge independently
checks the legal action set and bounds every exact numerator.

| Rerolls remaining | Exact, both builds | Reference timeout / lattice state cap | Matched root actions |
| --- | ---: | ---: | ---: |
| 1 | 1/4 | 3 / 3 | 28 |
| 2 | 2/4 | 2 / 2 | 47 |

All 75 root numerators, denominators, and state counts matched.
Summed solver time on the three matched roots was 28.88 seconds
for reference and 14.49 seconds for lattice (1.99×). V1 chose
an exact optimum on all three solved roots. The remaining five
have no exact label in this run. The lattice now reaches the state
cap on those cases; it gains no coverage at this budget for these
live-reroll roots. These are sample results, not app latency or
whole-game performance.

Next: raise the state cap in a separate diagnostic on the five
unresolved roots, and measure achievable exact coverage and the
memory cost before prioritizing state-count reductions. No app
changes.

### Higher-budget exact labels for the five unresolved reroll roots

`bash research/oracle-v58/run_eleven_turn_reroll_budget.sh` uses
500,000 states and a 60-second timeout to retry the five unresolved
roots, plus a nonconstant solved control. This is a fixed diagnostic
cohort from the previous paired run, not a new random sample. It
adds Linux peak RSS measurement without changing the solver.

All five retries solved exactly (all eight now have labels when
combined with the previous run). They used 268,785–485,987 states,
12.77–24.42 seconds per lattice process, and 29.5–52.0 MiB peak
RSS per process. The control matched every previous exact numerator.
The new labels found two strict last-reroll gains:

| Seed | Dice | V1 holds | Exact optimum holds | Gain in expected final BP |
| --- | --- | --- | --- | ---: |
| 751000 | 2, 4, 5, 6, 6 | 2, 4, 5, 6 | 4, 5, 6, 6 | 0.15893 |
| 751002 | 1, 4, 5, 6, 6 | 5, 6, 6 | 4, 5, 6, 6 | 0.03081 |

The other newly solved positions agree with the V1 choice. The
original implementation (without the lattice) matched all 56 action
numerators and state counts on both strict gains at the higher
budget; reproduce via `run_eleven_turn_reroll_budget.sh --reference`.
These gains compare the immediate actions with the same optimal
continuation, not V1 vs V2 whole-game scores. The measured runtime
is too high to assume an interactive deployment. Next sample new
11-turn last-reroll roots and use exact labels to test a lower-cost
screen, with no change to the live app.

### Fresh eleven-turn last-reroll shortlist audit

`bash research/oracle-v58/run_eleven_turn_shortlist.sh` freezes
the first 12 eligible V1 last-reroll decisions with 11 turns left
from a new seed range starting at 760000. It compares available
V1 ranks, one- and two-adaptive-turn feasible schedules, and the
simple rule of keeping the highest four dice. The exact comparator
includes all legal scoring and reroll actions. A shortlist includes
V1 plus one or three alternatives; its measured gain is an
optimistic ceiling assuming an exact selector within that slate,
not a playable gain. Blind replacement is measured separately.

At 500,000 states and 60 seconds, 7/12 solved and all five misses
hit the state cap. On the seven solved roots V1 was already
optimal, as were the top choices of both feasible schedules.
Blindly keeping the four highest dice lost on five roots and
cost 1.14828 expected final BP in total across those seven roots.
The new sample did not validate replacing V1 or estimate a policy
gain; capped roots have no exact label.

`node research/oracle-v58/eleven-turn-shortlist.mjs --controls`
checks the two previously known wins separately. The two-adaptive-
turn shortlist with three alternatives includes the exact optimum
in both; the one-adaptive-turn slate missed the optimum once but
still included an improving action. These positive controls do not
count toward fresh validation. Keep the feasible slate as a
research tool; reject the highest-four rule as a standalone
recommendation. Next label the five capped cases without changing
the frozen slate rankings, then decide if a selective challenger
screen merits new-seed confirmation. No app changes.

### Higher-budget completion of the frozen last-reroll audit

`bash research/oracle-v58/run_eleven_turn_shortlist_retry.sh`
retries only the five capped seed positions from the prior audit
at 1,000,000 states and 120 seconds. It uses the slate order stored
before labels were known; it neither reranks nor resamples.

Four more positions solve, using 542,583–724,958 states. V1 was
already optimal in all four, as were the two feasible-schedule top
choices. Across both budgets that is 11/12 solved, with zero
observed exact V1 misses. Seed 760004 still hits the state cap and
has no exact label. Keeping the highest four dice blindly lost on
eight of the 11 solved roots (1.53648 expected final BP summed).
This rejects that shortcut on the fresh sample; it does not rule
out all better rerolls or transfer the original two wins to a
whole-game estimate.

No app change. Do not spend another pass simply increasing the
budget on one unlabeled position. Next prioritize early/midgame
scoring, in particular close choices between increasing the
small-point bonus and securing a category threshold. Separate
gains under a fixed continuation from whole-game gains and use
unused seed ranges for any confirmation.

### Early and middle scoring: threshold now versus more Small Points

`bash research/oracle-v58/run_bonus_threshold_tradeoff.sh`
takes eight distinct V1 game streams per phase (15–20 or 11–14
turns left). Eligible decisions must present a strict trade-off
between taking a non-Balut category threshold now and scoring more
Small Points elsewhere. Eighteen challenger actions were tested.
The test records final category BP, final bonus BP and final
Small Points separately on paired dice, with the same fast V1
continuation after each forced decision. Each position gets 64
screen paths. The top positive option, if any, gets a disjoint
512-path holdout. The checks reconcile bonus plus category with
final Big Points on every path.

No middle challenger had a positive screen mean. Three earlier
challengers went to holdout. The strongest result was seed 770043
with 18 turns left: Choice:25 versus V1 Fours:8 (which banks 2 BP
now). Choice gained an estimated +0.299 final BP (approximate 95%
interval +0.135 to +0.463): +0.236 category BP and +0.063 bonus
BP. The other holdout estimates were +0.152 and −0.115, both with
intervals spanning zero. One of those gained on categories despite
losing bonus BP, so immediate higher Small Points is not a proxy
for final bonus gain either.

The +0.299 is a single-position estimate under fixed subsequent
V1, not exact optimality or a general early-game rule. Next freeze
a matcher for comparable *recoverable final-slot threshold* choices
and measure how often they occur and whether the effect repeats on
previously unseen cards, before testing full-game play. The app
and production recommendations are unchanged.

### Frozen recoverable final-slot threshold test

`bash research/oracle-v58/run_recoverable_threshold.sh` tests one
rule on 600 unused games at 15–20 turns left. When V1 could take
the threshold in the last slot of a sum category, the rule instead
takes the available positive defer action with the highest Small
Points if that score is higher and the threshold could be recovered
with at least a two-thirds probability on a single category-focused
turn. That probability is an exact dedicated-turn calculation,
not the probability over the actual subsequent game.

The rule matched 46/600 games (7.7%). The first 24 matching games
were compared over 256 independent paired continuations per
position. It estimated a loss of 0.189 final BP per matched
position (approximate across-position 95% interval −0.415 to
+0.038, fixed V1 continuation). Nine position means were positive
and 15 negative. The deferred threshold was recovered 99.87% of
the time in these simulations, but the mean loss fell primarily
in overall category points (−0.178 BP), with −0.011 in bonus BP.
Recovering the one threshold is therefore not a sufficient filter:
the rest of the board can still lose value.

Do not deploy the rule. Keep the case-specific positive results as
research only. Next attribute the category loss to other rows and
check whether a scorecard-level opportunity-cost filter identifies
a separable subset on new cards, without optimizing the same
holdout. No app changes.

### Whole-scorecard opportunity cost of deferring a threshold

`bash research/oracle-v58/run_threshold_opportunity_cost.sh`
replays the archived 24 positions on their original paired dice
and reconciles final Big Points by row. Choice accounts for
−0.369 BP on average, more than the total loss (−0.189);
gains in other categories partly offset it. This is attribution
within simulated V1 continuations, not a causal model for all games.

A separate pool starts at seed 800000. Thirty-three of 600 games
matched the recoverable-threshold pattern. On the first 24, 128
paired continuations per card estimate −0.214 final BP for the
unfiltered change (approximate across-position 95% interval
−0.384 to −0.044). Choice again accounts for the main loss
(−0.336 BP). The alternative used Choice for all 24.

A fixed whole-scorecard filter compares the two-actions' values
under the same two-adaptive-turn feasible schedule and only
nominates defer if its scheduled value is at least +0.05 BP
better. A difference of feasible policy values is not an optimal
action certificate. It selected one of the 24 fresh positions:
Choice:28 over Sixes:24 estimated +0.523 final BP on its paired
continuations (+0.453 from Choice), with no measured loss in Sixes.
One positive selection is not evidence that the filter generalizes.
Keep V1 unchanged. Next run the same frozen filter on a larger
unused sample, label selected cards first, and estimate incidence
without retuning the threshold or claiming gains in whole-game play.

### Incidence of the frozen early threshold filter

`bash research/oracle-v58/run_threshold_gate_incidence.sh` uses
2,400 untouched V1 seeds in six blocks. It retains the same
two-thirds focused recoverability and the same +0.05 BP
two-adaptive-turn feasible value margin, with no tuning on the
new outcomes. Every matching game contributes at most its first
eligible position; every accepted position receives 512 paired
simulations on its own unused dice seeds.

There were 144 pattern matches and only two recommendations
changed (2/2,400, or 0.083% of sampled games). Both held up under
V1 continuation: Choice:26 over Fives:10 at 16 turns estimated
+0.303 expected final BP (approximate 95% +0.146 to +0.459);
Choice:29 over Sixes:24 at 18 turns estimated +0.213 (+0.044 to
+0.382). Neither is an exact optimality result. Assigning zero to
unchanged prefixes yields +0.000215 expected BP per sampled game
prefix, with an approximate across-prefix interval spanning zero.
That is an incidence-weighted conditional estimate, not a paired
whole-game policy comparison.

The filter is too rare to justify a standalone policy iteration.
Keep the verified examples for regression. Next test whole-board
feasible nominations across a broader set of positive scoring
choices on unused seeds, without expanding this specific rule or
changing the live app.

### Whole-board scoring gate across all positive categories

`bash research/oracle-v58/run_whole_board_score_gate.sh` takes
the first V1 positive scoring decision with zero rerolls left
and another positive option in each sampled phase: 120 fresh V1
games at 18–22 turns and 120 separate fresh games at 12–16 turns.
Unlike the preceding filter, this does not require banking a
threshold or deferring to a higher Small Point score. It compares
all positive actions under the same two-adaptive-turn feasible
schedule and nominates the highest alternative only if at least
+0.05 BP ahead of V1. Each nominated change receives 128 paired
paths with the same fast V1 continuation.

| Phase | Changes | Positive/negative position estimates | Mean on changed positions | Mean across sampled prefixes |
| --- | ---: | ---: | ---: | ---: |
| 18–22 turns | 10/120 | 6 / 4 | +0.149 | +0.0124 |
| 12–16 turns | 7/120 | 7 / 0 | +0.319 | +0.0186 |

The early across-prefix interval spans zero. The middle estimate
has a descriptive across-prefix interval about +0.0014 to
+0.0358, but is driven by only seven changes and does not
establish a whole-game gain. Four of seven middle changes have
positive approximate within-position intervals; three include
zero. These are forced-action estimates under fixed V1; the
schedule difference does not certify the optimal action.

Next replay all seven middle changes on more disjoint dice,
including the borderline cases, and measure the same frozen
rule on a fresh game cohort. The early gate is not adopted, and
the current app remains unchanged.

### Independent midgame score-gate replay and holdout

`bash research/oracle-v58/run_midgame_score_gate_holdout.sh`
rechecks the same frozen +0.05 BP gate on the former seven
midgame selections (1,024 unseen paired paths each) and on 360
fresh V1 game seeds (256 disjoint paired paths for each selected
position). It also plays the actual sampled game stream from the
shared prefix, changing only this one choice and then using V1
for both arms. Unchanged games contribute zero.

* Archived choices: six of seven estimated positive in replay,
  mean +0.350 final BP across affected positions.
* Fresh games: 13/360 changes, nine positive and four negative
  position estimates. Mean +0.211 BP conditional on changing;
  incidence-weighted estimate +0.00763 BP per sampled prefix.
* Actual matched streams: +0.0194 mean BP across all 360 games
  (4 wins, 353 ties, 3 losses; approximate interval −0.053 to
  +0.092). No established policy uplift on that measure.

Seed 840313 is a concrete adverse case: Choice:26 over Fives:20
had +0.170 feasible schedule value but −0.371 estimated final BP
under V1 continuation (approximate 95% −0.625 to −0.117).
Thus the gate alone should not be adopted. Next compare the
fresh selected actions under a common exact-endgame continuation,
with a bounded test set and explicit accounting of any resource
limits, before choosing whether to build a second-stage filter.
No app changes.

### Midgame scoring with a common exact seven-turn continuation

`bash research/oracle-v58/run_midgame_score_exact_continuation.sh`
builds a research-only integer pre-roll output. After computing
the action table, it integrates the two rerolls and the first die
histogram under optimal play (the same integer weights used by
the recursive solver). It reuses solved successor states and
returns a signed numerator over 7776 to the power of three
times the remaining turns. The `--frozen` test independently
integrates all 252 first-roll histograms on a nonconstant
one-turn scorecard in JS, including multinomial counts. It also
checks that the pre-roll value does not depend on the placeholder
dice, while the legal root-action table does.

For the 13 frozen midgame switches from the 360-game holdout,
pair 16 new dice prefixes per switch, following V1 until seven
turns remain on both arms. Replace further simulation by the
exact expected outcome before the first roll of that turn.
All 208 pairs had exact continuations for both arms. The mean
estimated advantage across the 13 switches is +0.186 final BP
(approximate across-position 95% interval −0.008 to +0.379);
eight position estimates are positive, five negative. This is
exact only after the boundary. The earlier moves and incoming
dice prefixes still induce sampling uncertainty. The previously
adverse switch at seed 840313 is still slightly negative on this
small sample, but unresolved under the exact-tail continuation.

Keep the gate out of the app. Next increase the prefix sample
on a fixed set of disputed and promising roots, or test a
second-stage midgame confirmation gate on entirely new seeds.
Label observed separation as estimated, not game-wide proof.

### Higher-precision exact-tail diagnostic on four positions

`bash research/oracle-v58/run_midgame_score_exact_refine.sh`
replays four frozen midgame positions on 64 new paired prefixes
each, distinct from the original 16. Two were selected from
positive estimates and two from negative estimates, so this is
a targeted diagnostic, not a population test. All 256 pairs
receive exact seven-turn continuation for both arms.

| Seed | Estimated final BP difference | Approximate 95% interval |
| --- | ---: | ---: |
| 840091 | +0.719 | +0.486 to +0.953 |
| 840146 | −0.080 | −0.401 to +0.241 |
| 840197 | +0.182 | −0.074 to +0.439 |
| 840313 | −0.553 | −0.934 to −0.171 |

The adverse move at 840313 (Choice:26 over Fives:20) still loses
when both arms get the same optimal endgame; a positive feasible
schedule margin cannot protect against that loss. The gain at
840091 (Choice:24 over Sixes:12) survives, so dropping all such
moves would sacrifice good candidates. These are simulated
prefix estimates, not mathematical action certificates.

Keep the one-stage gate out of the app. Next freeze a second-stage
paired-continuation check before accepting a midgame nomination.
Test on new game seeds and keep screening and evaluation dice
disjoint; report how many switches remain and any losses.

### Frozen second-stage midgame confirmation

`bash research/oracle-v58/run_midgame_score_confirm.sh` takes
600 fresh games (seeds 850000–850599). It keeps the original
midgame feasible schedule gate. For each nomination only, use
256 paired V1 continuations to accept a switch if mean gain is
at least +0.05 BP and the approximate lower endpoint is above
zero. Then score *both accepted and rejected nominations* on
512 new disjoint paths. Actual matched game streams are checked
separately and do not affect selection.

| Rule | Switches | Positive/negative evaluation means | Mean on switches | Mean on all prefixes |
| --- | ---: | ---: | ---: | ---: |
| Schedule alone | 36/600 | 29 / 7 | +0.257 | +0.0154 |
| With confirmation | 19/600 | 19 / 0 | +0.443 | +0.0140 |

Eighteen of the 19 accepted moves have approximate per-position
intervals fully above zero on the evaluation paths. The stricter
rule screened out all seven negative estimates, and ten positive
ones, retaining most of the average prefix gain. Both rules
averaged +0.0267 realized BP on the actual matched streams.
With confirmation it was 6 wins, 592 ties and 2 losses; the
approximate interval (−0.0043 to +0.0576) still includes zero.
These results are for V1 continuation, not a proof of dominance
or interactive latency.

The research rule merits a check under equal exact final-seven
continuation on both arms before a broader playable-policy test.
Keep the scoring rule and any required computation out of the
live app for now.

### Transfer of the confirmed midgame decisions to exact endgame play

`bash research/oracle-v58/run_midgame_confirm_exact_transfer.sh`
replays all 19 decisions accepted by the frozen two-stage
midgame filter, with 24 new paired dice prefixes per position.
Both sides use V1 after the tested choice and the same exact
integer expectation once seven turns remain. These paths are
separate from both the original selection and evaluation paths.

All 456 pairs had exact tails for both arms. All 19 position
means were positive (only eight individual approximate intervals
are entirely above zero); the mean across switches was +0.346
final Big Points (approximate across-position 95% +0.246 to
+0.445). Counting unchanged prefixes in the same 600-game cohort
gives +0.0109 BP per prefix (+0.0052 to +0.0167). The new dice
check transfer of these fixed decisions; this is not a new game
cohort, an exact midgame solution, or an observed whole-game gain.

Next evaluate the frozen rule in new matched full games against
the same exact final-seven control. Unchanged games cancel, so
run both complete continuations only where the rule changes an
action. Report aggregate realized differences and any exact-tail
resource failures. Do not change the live app.

### Frozen midgame rule versus the same exact tail in whole games

`bash research/oracle-v58/run_midgame_confirm_exact_games.sh`
uses 1,200 untouched game seeds (860000–861199). It tests the
first eligible scoring opportunity per game, uses the frozen
schedule nomination and 256 paired confirmation paths, then
plays both continuations on the original matched game stream.
Both use V1 elsewhere before the same exact seven-turn policy.
Confirmation uses disjoint dice and never sees the evaluation
stream. If the policy cannot change an action, both arms are
identical by construction and the game contributes zero.

The schedule nominated 77 games; the confirmation accepted 40.
Across all 1,200 finished game pairs, the gain was **+0.0225
realized final BP** (17 wins, 1,180 ties, 3 losses; approximate
95% interval +0.0077 to +0.0373). Across the 40 changed games,
the mean gain was +0.675 (17 wins, 20 ties, 3 losses). All 681
budgeted deep-tail decisions solved exactly. The four final
turns use the existing independent JS exact path.

This is positive full-game evidence for a small, specific
midgame improvement over an otherwise identical exact-tail
control. It is not proof of optimal midgame play, a claim of
improvement in every facet, nor a runtime result. Next replicate
the frozen comparison on another untouched seed range before
tuning the rule. Keep production unchanged.

### Independent full-game replication of the frozen midgame rule

`ORACLE_REPLICATION=1 bash research/oracle-v58/run_midgame_confirm_exact_games.sh`
changes only the game seed range (870000–871199) and screening
dice range. The same candidate policy and exact final-seven control
are used without tuning. The prior cohort is retained separately.

| Batch | Games | Changes | Wins / ties / losses | Mean realized final BP |
| --- | ---: | ---: | ---: | ---: |
| Original | 1,200 | 40 | 17 / 1,180 / 3 | +0.0225 |
| Independent replication | 1,200 | 37 | 19 / 1,178 / 3 | +0.0358 |
| Combined | 2,400 | 77 | 36 / 2,358 / 6 | +0.0292 |

Replication interval: +0.0117 to +0.0599. Combined interval:
+0.0150 to +0.0433 (approximate paired 95% intervals).
All 1,311 budgeted deep-tail decisions solved exactly. Reproduce
the pooled accounting via `node research/oracle-v58/midgame-confirm-exact-replication-summary.mjs`,
which checks rule equality and disjoint seeds and replays the
recorded game deltas rather than averaging rounded statistics.

This replicates a small positive game-level improvement over the
same exact-tail baseline for one midgame scoring rule. It still
loses on some dice streams and does not address the opening.
Next profile the two-stage rule by component on fixed cases and
test faster execution only if it preserves its decisions. No
change to the app or deployment.

### Midgame scoring runtime split

Run `node research/oracle-v58/midgame-confirm-runtime.mjs` to
rebuild 15 fixed midgame inputs (five nominees accepted, five
rejected, five eligible inputs not nominated), time both stages
after startup, and verify the lean scoring-only comparator.
Reconstruction, output and assertions are outside the timed blocks.
The two confirmation implementations alternate timing order within
the seven repeated sweeps. First observations are reported separately
but are not fresh-process measurements. Node 24, Linux x64; not a
mobile, browser, or end-to-end app benchmark.

| Component | Warm median | Warm p90 |
| --- | ---: | ---: |
| Nomination screen (all eligible fixtures) | 60 ms | 74 ms |
| Original 256-pair confirmation (nominees) | 1,877 ms | 2,212 ms |
| Confirmation without score attribution (nominees) | 1,881 ms | 2,203 ms |
| Original stages combined (nominees) | 1,933 ms | 2,295 ms |

The lean variant reproduces the archived aggregate and acceptance
decision on all 77 nominations (19,712 paired paths, 40 acceptances),
but does not improve the median. Keep the original unchanged. On the
profiled inputs the continuation simulations, not score attribution,
dominate the nominated path. Next test sharing V1 evaluation work across
rolls or across paths on the same board. Preserve dice-order tie breaking,
floating-point reduction order, and all frozen selection results before
checking performance. No changes to the live app.

### Reuse V1 roll evaluations in the confirmation stage

`node research/oracle-v58/midgame-confirm-cache.mjs` benchmarks
a research-only, per-confirmation cache of up to 256 scorecards.
With identical category cell values and turns remaining, reuse the
score lookups and one-/two-reroll value tables. Enumerate legal
root holds in the original physical dice order and retain the same
floating-point reductions and tie rules. A fresh cache is used per
timing sample, never across nominees.

On ten timed frozen nominees (three repeated paired timings each),
the 256-path confirmation median fell from 1,988 ms to 1,034 ms
(paired median speedup 1.90×, p90 latency 2,315 → 1,226 ms) on the
same Node 24 Linux test server. This is not a browser or mobile
measurement. The cached engine matched 12,983 individual V1
actions and values on the same paired paths, and preserved all 77
archived nomination summaries and 40 acceptances from the first
full-game cohort. The fixed board limit held on every replay.
Neither the frozen rule nor the live app was switched. Next wire
the cache as an opt-in to the whole-game runner, validate the
independent cohort, and measure complete pipeline timing.

### Opt-in cache: independent replay and complete runner timing

Run `bash research/oracle-v58/check_midgame_confirm_cache.sh`.
This replays the second 1,200-game cohort with and without
`ORACLE_CONFIRM_CACHE=1` and compares both entire JSON outputs
byte-for-byte with the frozen archive. Both matched: all 61
nomination summaries (including score attribution), 37 changes,
the same paired game outcomes, and all 630 budgeted exact-tail
solves. The switch is off by default and changes only the V1
continuation computations used for confirmation.

One sequential eight-worker pair on the Node/Linux test box,
including build, screens, confirmations, exact tail and merge,
took 176.128 s with the cache and 176.431 s without. This does
not demonstrate an overall batch speedup; the isolated confirmation
gain is a separate measurement. Keep the optional research path,
not a new gameplay rule. Next test an unmodified two-stage scoring
rule earlier in the game on disjoint seeds, with the current
midgame and exact endgame identical in both arms. No change to
the live app.

### Early scoring transfer with the same midgame policy and exact tail

`bash research/oracle-v58/run_early_confirm_exact_games.sh`
reuses the two-stage scoring rule unchanged between 18 and 22 turns
remaining. It tests the first eligible last-roll positive-category
decision in that span. The candidate can change that one choice;
both arms then use the same midgame policy and exact final seven.
Midgame positions can differ after the early switch. A rejected
early choice yields identical arms, counted as a zero without
running a redundant pair. Approval uses 256 simulated continuations
with no access to the actual game's future dice.
`ORACLE_EARLY_REPLICATION=1` changes only the game and sampling seeds.

| Cohort | Games | Nominations / changes | Wins / ties / losses | Mean final BP |
| --- | ---: | ---: | ---: | ---: |
| 910000–910599 | 600 | 40 / 15 | 8 / 590 / 2 | +0.0233 |
| 920000–920599 | 600 | 34 / 12 | 2 / 595 / 3 | −0.0083 |
| Combined | 1,200 | 74 / 27 | 10 / 1,185 / 5 | +0.0075 |

Combined approximate paired 95% interval: −0.0097 to +0.0247
Big Points. All 458 budgeted endgame solves were exact. The same
midgame policy made one additional change in the candidate arm;
it did not change any other scoring decision in those paired arms.
`node research/oracle-v58/early-confirm-exact-summary.mjs`
verifies disjoint seed ranges, matching designs, and replays deltas.
The positive first sample did not replicate. Do not adopt this
early rule. Next diagnose the 27 fixed candidate positions with
fresh continuation dice and integrate out the exact tail, separating
selection bias from whole-game variance. No live app changes.

### Early scoring follow-up: fresh continuation dice on fixed decisions

`bash research/oracle-v58/run_early_confirm_exact_transfer.sh`
reconstructs the 27 accepted early decisions from the two fixed
cohorts. Separately test 256 fresh V1 continuation pairs per decision,
and 16 new paired prefixes per decision with the same midgame policy
on both arms. At the final-seven boundary, integrate all tail dice
under exact optimal play rather than playing one random ending.
The early confirmation, validation, prefix, and downstream
confirmation dice use disjoint seed ranges.

| Comparison on the 27 fixed decisions | Mean BP gain per switch | Positive / zero / negative position means |
| --- | ---: | ---: |
| Original V1 confirmation (selected on this) | +0.531 | 27 / 0 / 0 |
| Fresh V1 continuation pairs | +0.509 | 27 / 0 / 0 |
| Sampled prefixes, shared midgame policy and exact tail | +0.426 | 24 / 0 / 3 |

All 432 hybrid pairs were solved at the boundary on both arms.
The midgame scoring rule changed 14 control and 13 candidate
branches. The fixed-position result suggests the average signal
survives fresh dice and exact endgame play; it does not resolve
the individual negative estimates, prove early optimality, or
show an independent game-level gain. The 1,200-game result remains
inconclusive. Keep the early rule out and next evaluate the unchanged
rule on a larger untouched cohort, separating game-level results
from this fixed-position diagnostic. No change to the live app.

### Larger untouched early-scoring cohort

`ORACLE_EARLY_LARGE=1 bash research/oracle-v58/run_early_confirm_exact_games.sh`
changes only the population, seed streams, and block size. The
nomination, confirmation, same downstream policies and budget are
unchanged. Game seeds 950000–952399 and both confirmation streams
are disjoint from the previous cohorts and the fixed-root audit.

In 2,400 games, the rule nominated 133 moves, accepted 52, and
made a mean difference of +0.0075 final Big Points (13 improved,
2,379 tied, 8 worsened; approximate paired 95% interval −0.0048 to
+0.0198). All 881 budgeted deep-tail calls solved exactly.
Across all 3,600 games, +0.0075 BP (23 / 3,564 / 13; approximate
95% interval −0.0025 to +0.0175). Replicates the small positive
point estimate across the pooled smaller and larger samples, not
a demonstrated game-level gain. Keep the early rule research-only.

`node research/oracle-v58/early-confirm-exact-summary.mjs --large`
checks that only cohort parameters changed, checks seed separation,
and rebuilds the pooled accounting. Next replace the single
realized tail with independent paired prefixes and exact tail
values for **all** 52 switches in the large cohort (and keep zeros
for all nonswitches). This will estimate the population effect with
less ending-dice variance, separately from the realized-game test.
No live app changes.

### Population estimate with the exact final-seven tail integrated

`ORACLE_EARLY_LARGE=1 bash research/oracle-v58/run_early_confirm_exact_transfer.sh`
replays all 52 accepted decisions of the 2,400-game holdout
with 24 new paired prefixes each. Both arms use the same midgame
rule. At seven turns remaining each paired board gets its exact
value before rolling, not a sampled ending. The other 2,348 games
have identical policies and contribute zero. Early and midgame
continuations are still sampled; the confidence interval is
approximate and computed across the 2,400 prefix-level values.

All 1,248 pairs solved exactly at the tail boundary on both arms.
Mean estimated gain: +0.356 BP per switch, with 42 positive and
10 negative position means. Including nonswitches gives **+0.00771
BP/game** (approximate paired 95% +0.00470 to +0.01073). This is
consistent with the +0.00750 realized-game estimate whose interval
includes zero. It is evidence for a tiny expected gain under the
specified continuation, not a proof of early optimality or broad
improvement. Keep the candidate research-only. The first six
turns, opening rerolls and alternative score decisions were not
tested by this gate. Next evaluate new first-turn hold candidates
separately instead of tuning this rule on the holdout. Live app
unchanged.

### First-turn hold audit over all opening rolls

`bash research/oracle-v58/run_opening_hold_screen.sh` enumerates
all 252 opening histograms and weights them by the 7,776 ordered
dice rolls. V1 chose the same action ID for every permutation in
each histogram, and its actual recommendation matched the fast
guide at all 252 sorted roots. Enumerate every legal hold, then
nominate at most one alternative per histogram using the two-turn
feasible schedule. Nomination uses an exact integer comparison
against 0.05 BP. At 28 turns the denominator overflows Float64,
so display values use scaled integer division only.

The screen nominated 52 histograms (1,120 ordered rolls, 14.4%).
A paired 96-path V1-continuation check accepted only one:
1–1–1–4–6, where V1 keeps the 4 and the candidate keeps three 1s.
Its fresh 256-path estimate was +0.156 BP on that roll; weighted
across openings, +0.00040 BP (approximate dice-sampling 95%
−0.00044 to +0.00124). The roll occurs 20/7,776 times. This does
not establish an early gain or certify an optimal opening.
On the original 1–3–4–4–5 fixture, the best alternative hold
scored below V1 in the feasible schedule and did not pass.

Do not adopt the opening rule. Next integrate first-turn outcomes,
including the scoring action, and test the single accepted
candidate independently under a shared exact tail before deciding
whether the rare hold merits any further work. Keep live app unchanged.

### Exact current-turn and last-seven integration for the rare hold

`bash research/oracle-v58/run_opening_hold_integrated.sh`
tests the only accepted opening nomination, 1–1–1–4–6.
Fix the first hold and use V1 for subsequent decisions. Integrate
both remaining rolls of turn one over all ordered outcomes, with
integer total mass 7,776² per arm. The first transition for both
holds matches an independent 7,776-innovation enumeration.
Then sample 48 independent common continuations from each of
the 41 possible scored successors. In the hybrid estimate,
use V1 after the first turn and integrate the exact optimal final
seven from the scorecard before the first tail roll.

All 1,968 required successor-tail evaluations solved exactly.
The exact-turn/V1-continuation mean difference was −0.068 BP.
With both ends integrated, mean −0.059 BP (approximate paired
95% −0.228 to +0.110); weighted across opening rolls −0.00015
BP/game. Keeping three ones increases both the chance of scoring
a Balut (0.013% to 7.87%) and V1's chance of scratching Balut
(10.51% to 47.30%). The earlier positive estimate was not
confirmed, so do not adopt the hold. This does not rule out
the hold under a better continuation within the first turn.
Next test evaluating the whole first turn together using
learned final-score values, with fresh continuation dice
to test the resulting decisions. No live app changes.

### Plan the entire first turn from estimated successor values

`bash research/oracle-v58/run_opening_whole_turn.sh` estimates
the final Big Points value of each of the 75 reachable scored
successors from 128 shared V1 continuation streams. Using those
fixed estimates as terminal values, a backward integer recurrence
maximizes across every legal score action and hold at each remaining
roll. The turn is solved exactly for those estimates; the
continuation estimates are not exact values of optimal play.

All three V1 decisions were checked for invariance across the
7,776 physical die orders on the empty card before using histogram
compression. The probability mass of each first-turn policy is
integrated exactly and agrees with the backward recurrence.
The candidate differs from V1 for 94 of 252 first-roll histograms
(4,060 of 7,776 physical rolls), 72 second-roll histograms and
56 final-roll histograms (the latter two counts are unweighted
and include potentially unreachable positions).

Training gain +0.0780 final BP per opening. On 256 untouched
shared continuation streams, evaluate the frozen difference of
the two exact successor distributions: **+0.0560 BP** (approximate
paired 95% +0.0042 to +0.1077). This is an estimate under a
common post-opening V1 policy with all first-turn dice integrated,
not observed matched whole games or a proof of opening optimality.
Next replay the 47 changed successor channels under independently
sampled continuations and a common exact final seven. No live app changes.

### Transfer the frozen whole-turn opening to an exact final seven

`bash research/oracle-v58/run_opening_whole_turn_exact_tail.sh`
holds the entire first-turn candidate and V1 distributions fixed.
On 128 untouched common continuation streams evaluate all 47
successor channels with different probability. Use the same
V1 decisions after the first turn and before the last seven.
Compare a sampled V1 finish to the exact optimal final-seven
value calculated before the first tail roll. Both estimates
integrate all first-turn dice. All 6,016 required successor tail
values were solved within budget.

| Continuation | Estimated gain per opening | Approximate paired 95% |
| --- | ---: | ---: |
| V1 through finish | +0.0748 | −0.0117 to +0.1612 |
| Same V1 prefix, exact final seven | +0.0202 | −0.0419 to +0.0824 |
| Exact finish effect on relative gain | −0.0545 | −0.1128 to +0.0038 |

The apparent advantage shrinks with exact endgame play and is
not confirmed in that setting. Do not adopt this plan. Next fit
the 75 first-turn successor values directly against exact-tail
continuation on fresh training streams; evaluate the resulting
frozen plan on separate untouched streams before comparing
with this V1-trained version. The live app is unchanged.

### Fit opening values directly to exact-tail continuations

`bash research/oracle-v58/run_opening_exact_tail_fit.sh`
estimates the 75 first-turn successor values on 64 new shared
streams using the exact last seven. The fit retains the exact
tail numerators and solves the whole opening turn with integer
comparisons; only the V1-played gap before the tail is sampled.
The frozen fit changes 106 initial histograms (4,240 of 7,776
physical openings). Its training advantage was +0.1197 BP.

Test on 96 wholly separate shared streams with the same exact
finish for all three opening policies. All 4,800 required training
and 4,512 test successor values solved. Relative to the V1
opening, the exact-tail-trained opening estimated +0.0456 BP
(approx. 95% −0.0249 to +0.1160); the prior V1-trained candidate
estimated +0.0581 (approx. +0.0022 to +0.1141). Their direct
difference was −0.0125 (approx. −0.0494 to +0.0243).
The prior candidate's result over both independent exact-tail
cohorts (224 streams, exploratory pooled estimate) is +0.0365
BP, approx. −0.0064 to +0.0793. Neither fit earns adoption from
these tests. Next run a larger untouched replication of the two
frozen opening candidates, with the older candidate versus the
V1 opening as primary, rather than tune on these prefixes.
No live app changes.

### Independent replication of the two frozen opening plans

`bash research/oracle-v58/run_opening_exact_tail_fit_replication.sh`
loads both existing plans without fitting or tuning. It samples
320 untouched common continuation streams, integrates the entire
first turn and exact last seven, and uses the same V1 policy in
between. The primary comparison is the original V1-trained
whole-turn candidate against V1's opening; comparisons with the
exact-tail-trained candidate are secondary. All 15,040 required
tail values solved exactly.

| Comparison | Estimated BP per opening | Approximate paired 95% |
| --- | ---: | ---: |
| V1-trained plan vs V1 opening (primary) | +0.0519 | +0.0156 to +0.0881 |
| Exact-tail-trained plan vs V1 opening | +0.0711 | +0.0291 to +0.1131 |
| Exact-tail-trained vs V1-trained plan | +0.0192 | +0.0016 to +0.0368 |

`node research/oracle-v58/opening-exact-tail-fit-summary.mjs`
rechecks design/seed separation and pools the earlier holdouts
for context. In those exploratory pooled estimates the
V1-trained plan gains +0.0455 BP over 544 continuation streams;
the exact-tail-trained plan gains +0.0652 over 416. The pooled
difference between the plans is +0.0119 (approx. −0.0041 to
+0.0279), so do not select a winner from the latest secondary
result. This is improvement evidence under the tested continuation,
not global optimality or proof from realized games. Next evaluate
the frozen opening plans in matched full games with the same
midgame rule and exact endgame. Live app unchanged.

### Matched whole games for the frozen opening plans

`bash research/oracle-v58/run_opening_whole_games.sh` plays
240 new common dice streams through all 28 turns. Compare the
V1 opening to both frozen whole-turn plans. Every arm uses
the same midgame policy and exact final seven (the actual midgame
positions may differ). Reuse post-opening play only when the
first-turn scored successor is identical. The initial V1 plan
matches the actual V1 trace on every sampled first turn.

| Opening comparison | Mean realized final BP | W / T / L | Approximate paired 95% |
| --- | ---: | ---: | ---: |
| V1-trained vs V1 opening (primary) | +0.0667 | 51 / 144 / 45 | −0.2024 to +0.3357 |
| Exact-tail-trained vs V1 opening | +0.0458 | 56 / 136 / 48 | −0.2268 to +0.3185 |
| Exact-tail-trained vs V1-trained | −0.0208 | 26 / 192 / 22 | −0.2080 to +0.1663 |

The opening score changed in 137 primary and 147 secondary
pairs. All 3,738 budgeted endgame values solved exactly.
No measured whole-game improvement is established by this
pilot; the uncertainty is much wider than in the integrated
opening/ending test. Next separate which first-turn gains come
from choosing a hold versus picking a scoring category, using
fresh shared continuations and exactly integrated dice at the
start and finish. No live app changes.

### Separate first-turn reroll decisions from category selection

`bash research/oracle-v58/run_opening_factorial_exact_tail.sh`
reuses the original 128-stream V1-trained first-turn values,
without refitting. Four policies have their full first-turn dice
probability integrated: V1; choose whether and what to reroll but
keep V1's preferred category whenever scoring; choose the
category but leave V1's rolls and stopping decisions alone;
optimize both together. The first and fourth distributions must
agree exactly with the previously frozen versions. Evaluate on
96 fresh common V1 continuation streams up to seven turns left;
all 4,512 required tail values solve exactly before the tail roll.

| First-turn change | Estimated final BP gain vs V1 opening | Approximate 95% |
| --- | ---: | ---: |
| Reroll timing/hold only | +0.0528 | +0.0179 to +0.0877 |
| Scoring category only | +0.0515 | +0.0002 to +0.1028 |
| Together | +0.1167 | +0.0486 to +0.1849 |
| Interaction beyond sum | +0.0125 | −0.0136 to +0.0385 |

All contrasts share the same samples; intervals are individual,
not multiplicity-adjusted. The initial reroll result supports a
gain even when category selection is left to V1. It still combines
stop/continue timing with which dice are held, and the category-only
interval is marginal. Next isolate timing versus hold choice on
fresh streams with frozen categories and keep app unchanged.

### Separate first-turn reroll timing from which dice are held

`bash research/oracle-v58/run_opening_reroll_factorial.sh`
keeps V1's preferred category whenever scoring. Hold-only
re-optimizes which dice to keep only where V1 would reroll.
Timing-only chooses whether to reroll, using V1's highest-ranked
hold if rerolling (including counterfactual holds at V1 stops,
resolved in canonical sorted dice order). The joint policy can
change both and its exact successor masses match the prior test.

On 96 new shared continuations, with all opening dice integrated
and all 3,936 required exact endgame values solved:

| First-turn change | Estimated final BP gain vs V1 | Approximate 95% |
| --- | ---: | ---: |
| Hold choice only | +0.0282 | −0.0123 to +0.0686 |
| Timing only | +0.0042 | +0.0003 to +0.0082 |
| Both | +0.0328 | −0.0084 to +0.0740 |
| Interaction beyond sum | +0.0004 | −0.0023 to +0.0031 |

Most of the point estimate is attributable to hold choice, but
that component remains uncertain. The timing effect is tiny and
its nominal interval only just clears zero (individual, not
multiplicity-adjusted intervals). Keep both research-only. Next
replicate the frozen hold-only contrast on more untouched
continuations with the same exact tail. No live app changes.

### Independent replication of the frozen opening hold policy

Run `ORACLE_OPENING_HOLD_REPLICATION=1 bash research/oracle-v58/run_opening_reroll_factorial.sh`.
The primary contrast is which dice to keep, with V1 deciding
whether to reroll and which category to score. The policy,
successor masses and solver settings are unchanged. Only the
shared midgame streams change: 256 unused seeds, with exact
integration of opening dice and the last seven turns (10,496
required exact values across 41 affected successor cards).

| First-turn change | Estimated final BP gain vs V1 | Approximate 95% |
| --- | ---: | ---: |
| Hold choice only (primary) | +0.02634 | +0.00555 to +0.04714 |
| Timing only | +0.00183 | −0.00035 to +0.00400 |
| Both | +0.02570 | +0.00450 to +0.04690 |
| Extra timing after improved holds | −0.00065 | −0.00405 to +0.00276 |

The exploratory pool of 352 streams gives +0.02684 for hold choice
(+0.00815 to +0.04553). Intervals use one paired observation per
continuation, not one per successor card. The hold-only estimate
replicates on an untouched sample; timing adds no dependable
benefit under this design. Neither contrast is a realized
whole-game result or a proof of opening optimality.

Next: replay the frozen hold-only policy on untouched matched
whole games with identical V1 middle play and exact final seven.
Sample realized opening dice rather than averaging them away,
and report each paired difference without tuning the policy.
Keep the app unchanged.

### Realized whole-game test of the frozen opening hold policy

Run `bash research/oracle-v58/run_opening_hold_whole_games.sh`.
Freeze the same hold-only plan and verify the exact successor
masses against the prior run before sampling. In all 512 fresh
pairs, both arms see the same physical dice stream and use V1
for turns 2–21 and exact play for turns 22–28. Reuse an end result
only when the first-turn score action leaves the same scorecard.
The control's opening matches the actual V1 trace on every seed.

- Hold policy vs V1 opening: **+0.0332 realized Big Points**
  (67 wins / 389 ties / 56 losses; paired approximate 95%:
  −0.1169 to +0.1833).
- First-turn paths differed in 251 games; the scored successor
  differed in 200. All 6,046 distinct deep solves succeeded
  with no budget fallback.

The measured mean is in line with the prior +0.0263 estimate,
but the whole-game interval includes zero. The estimate integrated
opening and endgame dice instead of sampling realized scores,
so it has lower variance and is not another whole-game cohort.
Keep the hold policy in research and do not tune it on these games.

Next return to expanding exact coverage: test a guarded 12-turn
integer build on fresh V1 positions with realistic scorecards
and separate last-reroll and scoring roots. Include 11-turn
parity controls and report budget-limited cases separately from
solved roots. No app changes.

### Exact 12-turn frontier with guarded integer arithmetic

`bash research/oracle-v58/run_twelve_turn_frontier.sh` builds an
opt-in 12-turn variant with 8 limbs (512 bits, against the
conservative bound `13 * 3 * 12 + 6 = 474`). It does not change
the playable defaults. On three 11-turn controls it preserves all
84 exact action numerators, the denominator and state count.

On real V1 scorecards sampled without looking at outcomes, a
500,000-state / 60-second budget solved 2/6 score-only positions,
0/6 with one reroll left and 0/6 with two. The other 16 hit the
state limit, not the clock. V1 was optimal at both solved roots.

`run_twelve_turn_frontier.sh --retry` raised the limit to
1,000,000 states / 120 seconds on six diagnostic roots: both
reroll stages for the two solved scorecards, and the scoring and
first-roll roots of the first capped card. Four more solved
exactly; the other two still hit the state cap. On **1-3-3-3-5**
with two rerolls available, holding the three 3s rather than
V1's single 5 gains **0.09507 expected Big Points** under optimal
continuation. The solve used 531,828 states and about 32 seconds
in the concurrent lattice benchmark. The `--reference` build
using direct hold enumeration independently matched all 21
action numerators on that position.

This is the first exact strict improvement at 12 turns in this
branch. Six of 18 sampled positions are now solved, with the
larger budget only attempted on the selected six; no claim about
the remaining positions, all 12-turn states, or app latency.
Next investigate compressing interchangeable zero-reward scoring
slots after the global bonus has locked. Check all action
numerators against the uncompressed build, and report coverage
on the same capped roots before testing any policy. App unchanged.

### Neutral-slot quotient: exact, but not useful at the 12-turn frontier

The opt-in `ORACLE_NEUTRAL_SLOTS` build groups open scoring slots
whose rewards no longer depend on their dice outcomes. It requires
both an irreversibly locked Small Points bonus and a category with
no further Big Point reward. For every roll, each such slot admits
the same transition: consume one open slot for zero incremental
reward. Grouping by their combined count preserves the Bellman
maximum by induction on remaining slots. Balut stays distinct,
and the root retains real category IDs for scoring and plan export.
No default behavior changes.

`bash research/oracle-v58/run_neutral_slot_frontier.sh`:

- On a prescribed seven-turn board with five neutral categories
  and live Choice/Balut rewards, memo size fell from 126 to 22 in
  each of the three reroll stages. All 31 root action numerators match.
- On the 18 actual V1 12-turn positions, both builds solved the
  same 2/18 at the 500,000-state limit. All 12 solved action
  numerators match; the combined memo sizes were 974,262 without
  the quotient and 974,256 with it. Concurrent runtimes were
  53.5s and 56.6s, respectively. No frontier coverage or measured
  runtime improvement.
- In the `--late` incidence audit, none of 256 fresh V1 traces
  had two neutral categories at the first roll with 7, 9 or 12
  turns remaining. This only tests the observed root boards,
  not every descendant reachable by an optimal policy.

Do not turn this on by default. Next test depth-adaptive exact
arithmetic: most recursive nodes need far fewer than the
12-turn build's eight 64-bit limbs. Retain the same overflow
checks and compare frozen action numerators and timings first;
if speed improves, retry capped roots at a higher state budget.
Live app unchanged.

### Depth-adaptive exact integer arithmetic

`ORACLE_DEPTH_LIMBS` narrows arithmetic and comparison loops to
`ceil((13 * 3 * n + 6) / 64)` limbs at a subtree with `n` turns.
It keeps fixed storage, overflow checks and the same search.
The width is scoped to the recursive call. Remaining turns only
decrease in descendants; all probability intermediates are bounded
by their complete chance mass times the reward bound. The checked
build also tests that omitted input limbs are zero.

`bash research/oracle-v58/run_depth_limb_frontier.sh` preserves
all 108 root numerators, denominators and memo sizes across six
solved 11–12-turn positions. It is faster on 6/6 in this timed
pairing (97.0s vs 72.9s summed, **1.33x** wholesale speedup
for these solves). The separate `--checked` pass confirms parity
while checking high limbs. This is native test-server timing,
not app or device latency.

With `--broad`, the remaining ten 500k-capped 12-turn positions
were retried at 1M states / 120s. Three additional roots solved,
all from the same scorecard. Across the original 18 positions,
this brings coverage to **9/18**, with three strict improvements.
On the additional scorecard:

- Two rerolls left, **1-2-3-4-6**: hold the 6 rather than
  V1's 4 (**+0.05490 expected BP**).
- No rerolls left, **3-3-6-6-6**: score Choice 24 instead of
  Sixes 18 (**+0.03197 expected BP**).
- With one reroll left, V1 already chose an exact best move.

`--broad-reference` verified all 43 action numerators on the
two new strict improvements with fixed-width direct hold
enumeration. The gains are exact on these positions under
optimal continuation, not a population-wide gain. Broader
coverage reflects the larger state budget; the speed change skips
unneeded arithmetic, not states. App unchanged.

Next tighten the repeated unit-weight sums in the exact hold
lattice. Try a guarded specialized addition and retain it only
if the same states and action numerators solve faster on a
matched benchmark.

### Batched exact hold sums and 12-turn coverage at 1.5M states

`ORACLE_BATCH_UNIT_HOLDS` sums each column of the lattice's six
equally likely child values once before carrying into the next
limb. No change to probability, legal moves or memo traversal.
The 128-bit intermediate accommodates the 67-bit maximum sum
(including carry), and an overflowing final carry still throws.

`bash research/oracle-v58/run_unit_hold_frontier.sh` preserves
108 exact action numerators, denominators and state counts on
six 11–12-turn positions. Relative to the depth-adaptive build
without batching, native aggregate solve time fell from 73.8s
to 61.4s (**1.20x speedup**, faster on 6/6 in this pairing).
The separate `--checked` pass also compared against direct hold
enumeration on coefficient fixtures and checked omitted limbs.

With `--retry`, a research-only 1.5M-state / 120-second limit
solved 4 of the 9 remaining frozen 12-turn positions. V1 was
already optimal in all four, including a scratch with 12 turns
left. The five others capped on states. Unbatched arithmetic
reproduced all 84 action numerators on the four newly solved
positions (`--retry-reference`).

The original cohort now has **13/18** exact positions and
**three** strict improvements over V1. This is coverage under
escalating research budgets on one frozen cohort, not a
general solve rate, and the extra solutions come from the
higher state cap rather than a reduction in states. Next run
a fresh 12-turn cohort spread over all three roll stages at
the same budget, distinguishing hold, score and scratch
gaps. App unchanged.

### Fresh 12-turn holdout across scoring, scratches and rerolls

`bash research/oracle-v58/run_twelve_turn_holdout.sh` freezes 24
fresh V1 positions from disjoint seed ranges, eight at each
stage (zero, one or two rerolls available). The sample uses the
first eligible games per stage without selecting on score or
eventual outcome. Each position comes from a distinct game.
Budget: 1.5M states / 120 seconds per position (research only).

| Rerolls remaining | Exact / sample | V1 strictly below optimum |
| --- | ---: | ---: |
| 0 | 7/8 | 3 |
| 1 | 8/8 | 3 |
| 2 | 4/8 | 1 |

All five unresolved positions hit the state cap, not the clock.
Among the solved positions, four V1 rerolls, one positive scoring
choice and two scratches were strictly worse. In one of the
scratch cases the optimal move was another scratch (Balut
instead of Straight, **+0.11611** expected final BP). In the
other the optimal move was to score Sixes instead of scratching
Balut (**+0.03507**). The positive scoring gain was Choice 24
instead of Sixes 18 (**+0.05226**). Reroll gains ran from
+0.00875 to +0.08422. Gains are exact conditional on optimal
continuation from the sampled position, not measured uplift
over entire games. Stage quotas and unsolved positions preclude
a population-wide win-rate claim.

The `--reference` run matched all 135 action numerators on
the seven improved positions using fixed-width direct hold
enumeration. This reference kept the same state cap and needed
a longer wall-time limit; one case took 130 seconds.

Next audit both scratch choices separately on a fresh targeted
12-turn sample: when to score instead, and which category to
scratch if scratching. Report any exact gap against the best in
each family; don't tune a heuristic on the 24-position holdout.
App unchanged.

### Separate scratch-category and scratch-versus-score errors at 12 turns

`bash research/oracle-v58/run_twelve_turn_scratch_audit.sh` examined
256 fresh V1 game prefixes. At the final roll with 12 turns
left, V1 scratched in 64; 63 had at least two legal scratches
and one positive score. The first 24 eligible positions were
frozen in seed order. All 24 solved exactly within the
1.5M-state / 120-second research budget.

For each board, the regret of V1's scratch equals the loss
inside the scratch family plus any advantage of the best
positive score over the best scratch, with both computed from
exact action numerators.

- **Which category to scratch:** six positions offered a better
  scratch, ranging +0.0040 to +0.2668 expected final Big Points.
  All six V1 moves scratched Straight; the best scratch was
  Balut in five and Sixes in one.
- **Whether to scratch:** positive scoring beat even the best
  scratch in two other positions (+0.0077 and +0.0587).
- The old two-turn feasible schedule was not a safe selector
  here. Its top scratch improved none and worsened one; a
  strict positive-over-scratch lower-bound comparison gave
  one better and one worse change. Lower bounds do not certify
  the ordering of two moves.

The `--reference` run matched all 36 action numerators on
the eight improved positions with the fixed-width build.

The exact gains are per position under optimal continuation.
The targeted sample is not a denominator for whole-game
improvement or a reason to always prefer scratching Balut.
Next freeze and test the narrow Straight-to-Balut hypothesis on
fresh V1 Straight scratches, reporting total incidence, ties
and exact losses as well as gains. No app changes.

### A narrow Straight-to-Balut scratch switch passes a fresh exact test

`bash research/oracle-v58/run_twelve_turn_straight_scratch.sh`
starts from V1's final-roll Straight scratches with 12 turns left
and a legal Balut scratch. The selective candidate switches only
when Straight has not previously been scratched and Balut has at
least three open slots. The broader comparison always switches
within the eligible V1 positions. These filters were fixed before
solving new positions. The prefix scan widened from 512 to 1,024
before any values were solved to fill the selective quota.

V1 scratched Straight in 113/1,024 prefixes; Balut could be
scratched in 109; 18 matched the selective rule (1.76% of all
prefixes). The benchmark solved the first 16 in each stratum
under the same 1.5M-state cap, all exactly:

| Switch on a solved board | Gains / ties / losses | Mean exact gain | Range |
| --- | ---: | ---: | ---: |
| Selective qualifies | 16 / 0 / 0 | +0.11007 BP | +0.02454 to +0.26884 |
| Only the broader rule qualifies | 4 / 0 / 12 | −0.10199 BP | −0.35884 to +0.40915 |

Balut was the exact best scratch in 16/16 selective roots and
the overall best move in 13/16. The broader switch is unsafe.
Even the selective switch is not proved universally safe;
these gains assume optimal continuation and are conditional on
a rare situation. No deployment.

The `--reference` run matched all 17 exact action numerators
on both selective gain extremes and the largest broad-rule loss.

Next test whether the frozen selective rule transfers when V1
plays the intervening turns and only the last seven are exact.
Use untouched prefixes and paired dice, integrating the exact
tail score for each branch. Report incidence and estimated
gain per game including nonswitches. App unchanged.

### Transfer the frozen Straight-to-Balut switch to V1 middle play

`bash research/oracle-v58/run_twelve_turn_straight_transfer.sh`
applies the prior selective predicate unchanged on 1,600 new V1
prefixes. V1 scratched Straight in 197, Balut was a legal scratch
in 186, and the rule switched 37 times (2.31%). For each switched
position, simulate four intervening turns with V1 for both
actions using the same 64 fresh dice streams. Integrate the
final seven turns exactly from their starting scorecards rather
than sampling those outcomes. All 3,604 distinct requested
tail values solved; 2,368 paired continuations contribute.

- Conditional on switching: **+0.08338 expected Big Points**
  (approx. 95% +0.06512 to +0.10164); 36 positive prefix
  averages and one negative (−0.00819).
- Including the 1,563 nonswitches as zeros: **+0.00193 expected
  Big Points per tested game** (approx. 95% +0.00119 to +0.00267).

Intervals treat each sampled prefix as the unit, not each
continuation as an independent game. The gain transfers under
this continuation design, but is small across a game because
the switch is rare. The result is not realized game uplift or
a proof of universal improvement, and does not justify the
broader switch. Live app unchanged.

Next validate the narrow scratch rule in new matched realized
games, against the same exact last-seven reference and without
opening or midgame scoring changes. Reuse shared play for
nonswitches, and report the full game interval; a wide interval
is expected for a change this rare.

### Realized whole-game test of the narrow Straight-to-Balut switch

`bash research/oracle-v58/run_twelve_turn_straight_whole_games.sh`
scans 4,800 new V1 game seeds with the unchanged rule. Both arms
play V1 before the final seven turns, except the isolated
score-zero move at 12 turns left; they then share the same exact
endgame solver, but receive their own scorecards. Simulate both
branches with identical physical dice on every switch. For a
nonswitch the policies are identical, so the paired gap is
exactly zero; no need to run the same endgame twice.

- Switch incidence: 94/4,800 (1.96%), all 1,467 distinct deep
  endgame solves successful.
- Realized result: **+0.00292 Big Points per game**, 10 wins,
  4,788 ties and 2 losses; paired approximate 95% from −0.00104
  to +0.00688.
- In the 94 switched games: +0.14894 Big Points on average
  (approx. −0.05204 to +0.34991).

This agrees directionally with the prior +0.00193 estimated
game-wide effect but does not establish a nonzero realized
gain. The narrow rule stays research-only. App unchanged.

Next consolidate the exact-seven tail, frozen midgame scoring
gate and selective scratch rule in one offline policy benchmark.
Use independent matched games and expose ablations (same middle
and tail with and without the scratch change); do not conflate an
endgame gain with improvements earlier in the game. Keep opening
changes out of this comparison and do not touch the live app.

### Offline benchmark of the endgame, midgame scoring and scratch rules

`bash research/oracle-v58/run_oracle_v2_policy_stack.sh` combines
the exact final-seven tail with the frozen midgame positive
scoring gate and the narrow 12-turn Straight-to-Balut switch.
It plays 640 fresh matched whole games. Five arms use identical
physical dice: V1, exact tail only, tail plus midgame scoring,
tail plus scratch, and all three. Every arm leaves the opening
unchanged. The full stack tests scratch eligibility on the board
reached after any earlier midgame change.

| Comparison | Realized Big Points/game | Approx. paired 95% |
| --- | ---: | ---: |
| Full stack vs V1 | +0.41250 | +0.28721 to +0.53779 |
| Exact tail alone vs V1 | +0.37969 | +0.25691 to +0.50246 |
| Midgame scoring vs same exact tail | +0.03281 | +0.00862 to +0.05701 |
| Scratch alone vs same exact tail | 0.00000 | no differences observed |
| Scratch added to midgame scoring | 0.00000 | no differences observed |

The full stack had 188 wins, 378 ties and 74 losses; the
midgame scoring arm changed 23 decisions (9 wins, 630 ties
and 1 loss in the comparison to exact tail). The scratch rule
activated in 12 games, with one overlap in the combined arm,
and did not change a final score in this sample. All 5,713
distinct deep endgame calls solved without fallback. These are
paired realized outcomes; statistically positive mean gains are
not wins on every dice stream, and most of the measured gain
comes from the exact ending. No opening claim or app change.

Next make larger ablation runs cheaper. Test replacing duplicate
short-horizon JS work with the native exact solver (same legal
action numerators, tie policy and realized outputs) before
replicating the stack on an independent larger cohort.

### Native short-tail route for larger policy benchmarks

`bash research/oracle-v58/run_oracle_v2_short_tail_parity.sh`
replays 24 frozen policy-stack games (12 with an earlier rule
change, 12 without). An optional benchmark callback replaces
the JavaScript Bellman calculations at 1–4 turns with native
exact results cached per scorecard, dice and reroll stage.
V1-on-tie and the exact action ranking are unchanged. The
default JavaScript route is still available and unchanged.

| Turns remaining | Matched distinct positions within games | Exact action numerators |
| --- | ---: | ---: |
| 1 | 93 | 1,255 |
| 2 | 98 | 1,490 |
| 3 | 97 | 1,594 |
| 4 | 101 | 1,498 |
| Total | 389 | 5,837 |

All numerators and denominators match the JS solver, and all
five arms reproduced the original scores and policy changes in
all 24 games. The new route was faster on 23/24; summed
game-runner times were 708.5s vs 412.4s under the paired test
(**1.72x** faster), including both the native backend and reuse
of repeated short positions, excluding the separate parity
checks. These are aggregate offline timings, not app latency.

Next run the same policy stack on a larger untouched cohort
with the cached native short-tail route. Preserve the ablations
and report the replication separately from the original 640
games. No changes to the live app.

### Independent 960-game policy-stack replication

`ORACLE_STACK_REPLICATION=1 bash research/oracle-v58/run_oracle_v2_policy_stack.sh`
runs the unchanged five policy arms against 960 new matched dice
streams, with a disjoint confirmation-path seed range. The opt-in
cached native solver handles 1–4 turns; the original benchmark
still uses the default JS route for those turns. Both exact routes
preserve V1 on ties. The replication completed 8,579 distinct
deep and 11,354 distinct short exact solves without fallback
in 27 minutes on the test server.

| Realized BP per game | Original 640 | New 960 (approx. 95% interval) |
| --- | ---: | ---: |
| Full stack vs V1 | +0.41250 | +0.47188 [+0.37211, +0.57164] |
| Exact final seven vs V1 | +0.37969 | +0.45417 [+0.35493, +0.55340] |
| Midgame scoring vs exact final seven | +0.03281 | +0.00729 [−0.01626, +0.03085] |
| Scratch after midgame vs no scratch | 0 | +0.01042 [−0.00281, +0.02364] |
| Combined earlier rules vs exact final seven | +0.03281 | +0.01771 [−0.00929, +0.04471] |

The full stack had 317 wins, 525 ties and 118 losses in the new
cohort. There were 37 midgame changes and 19 scratch changes in
the combined arm; 18 scratch changes without the midgame rule.
One overlap produced no interaction in final scores. The observed
whole-game gain over V1 replicated, driven chiefly by the exact
ending. The earlier-rule increments in this cohort are uncertain.
Across both disjoint cohorts (1,600 games, descriptive pooling),
the full stack averaged +0.44813 BP vs V1 and exact ending alone
+0.42438. No opening changes; no guarantee across phases or
individual games. No app changes.

Next isolate a frozen opening hold policy on top of the exact
ending and the midgame scoring candidate. Compare it to the
same stack *without* opening changes using fresh matched full
games; keep the uncertain scratch rule out of that attribution
test. If an earlier change alters the distribution of midgame
positions, reevaluate the midgame gate on that arm's actual
scorecard rather than transplanting the V1 decision.

### Opening hold × midgame scoring under the exact final seven

`bash research/oracle-v58/run_opening_hold_policy_stack.sh`
runs a 2×2 ablation against 640 new matched full-game dice
streams. All four experimental arms share the same exact ending;
the frozen opening policy changes which dice to keep, not the
stop or scoring rule at a given first-round dice state. The
midgame score rule is independently applied to each actual
board with common confirmation seeds. Scratch is disabled.
Alongside the four arms a V1-only baseline measures the
whole-game difference. Cached native calls solved 7,756 deep
and 10,314 short distinct endgame states (no fallback).

| Realized difference | BP/game | Approx. 95% interval |
| --- | ---: | ---: |
| Full opening/midgame/tail vs V1 | +0.50313 | [+0.32883, +0.67742] |
| Exact final seven alone vs V1 | +0.52969 | [+0.40727, +0.65211] |
| Add opening holds to midgame/tail | −0.01250 | [−0.14693, +0.12193] |
| Add opening holds to tail alone | −0.02500 | [−0.15893, +0.10893] |
| Add midgame to tail, no opening change | −0.01406 | [−0.04662, +0.01850] |
| Add midgame to tail, with opening change | −0.00156 | [−0.03267, +0.02954] |

The opening policy changed a hold in 307 games and the recorded
first-round category or score in 243. The midgame override changed
27 games without the opening rule and 22 with it; the selected
override differed between streams in 13 games. The score
interaction was +0.01250 BP/game, with interval spanning zero.
Neither earlier change adds a reliable whole-game gain here.
The positive result versus V1 is still driven by the exact
ending. Do not adopt the opening rule based on its favorable
continuation estimates. App unchanged.

Next expand exact-position references rather than tuning the
opening policy to these 640 seeds. In particular freeze a small
fresh 13-turn audit by reroll stage, enforce a conservative
integer-depth bound and record how often the work cap binds.
Before widening it, compare all exact root numerators with a
fixed-width reference on the solved subset.

### Thirteen-turn exact reference frontier

`bash research/oracle-v58/run_thirteen_turn_holdout.sh`
freezes 18 fresh V1 positions at 13 turns, six at each reroll
stage. A research-only nine-limb build covers the conservative
513-bit bound `13 × 3 × 13 + 6`. The usual 7–12-turn builds and
their budgets are unchanged. At 1.5M states the build solved 8
positions; `--retry` only retests the 10 capped positions at 2M,
solving two more. All eight failures after retry are explicit
state-limit results; no fallback is labeled exact.

| Rerolls remaining | Exact at 1.5M | Exact after 2M retry | Strict upgrades over V1 |
| --- | ---: | ---: | ---: |
| 0 | 2/6 | 3/6 | 0 |
| 1 | 3/6 | 4/6 | 2 |
| 2 | 3/6 | 3/6 | 2 |
| Total | 8/18 | 10/18 | 4 |

For [4,6,4,6,5] with one reroll left, scoring Choice for 25
instead of rerolling while keeping the two fours gains
**0.23866 expected final BP** under optimal continuation.
The other upgrades were hold choices (+0.01398, +0.02175, and
+0.03736 BP). Both `--reference` runs (set
`ORACLE_RETRY_REFERENCE=1` for newly solved retry roots)
matched all **171 legal-action numerators**, denominators and
state counts against fixed-width direct enumeration. Initial
solved roots took about 35–54 seconds in the parallel test;
the two retry solves took 64–75 seconds. This is offline
position-level evidence, not full coverage at 13, a whole-game
uplift measurement, or interactive app timing.

Next investigate a lossless packed key for the integer solver's
canonical-state memo as an opt-in research comparison.
Check that the remaining slot counts, capped category progress,
bonus state and survival flags fit without collisions; retain
the prior key for the reference. Compare bit-for-bit root
numerators, visited states and elapsed time on the same solved
12–13-turn roots before using it on capped positions.

### Lossless packed memo key: exact parity, negligible timing gain

`bash research/oracle-v58/run_packed_state_key_benchmark.sh`
compares the unchanged canonical-state memo to an opt-in
60-bit key. It uses seven 3-bit slot counts, four 7-bit progress
fields (127 encodes DEAD), a 9-bit bonus phase (511 encodes
BONUS_LOCKED), and two survival bits. Each field is recoverable
without losing any distinctions in the original key; the
checked build decodes every visited key and compares it to its
source state. This option is restricted to compact integer
state without the separately experimental neutral-slot quotient.

Four solved 12-turn and all ten solved 13-turn positions
reproduced **228 exact legal-action numerators**, denominators
and state counts (14,910,991 states summed across roots) in
the original, packed, and checked builds. With paired order
alternating by root, the original took 599.6 summed seconds
and the unchecked packed key 595.4 seconds (1.007×, faster on
9/14). The separately checked build always ran third, so its
timing is not a controlled comparison. The unchecked gain is
too small to claim a material speedup or to justify changing
the default. It does not expand exact coverage. App unchanged.

Next split the same native workload into exclusive time for
stop-table construction, hold/reroll calculation, reduction,
and memo/overhead. Use low-overhead sampling or paired timed
builds so instrumentation does not become the main cost. Focus
the next optimization on the measured bottleneck instead of
further tuning the map hash on these fixtures.

### Native phase profile: comparing legal holds dominates

`bash research/oracle-v58/run_phase_profile_benchmark.sh`
profiles nine solved 12–13-turn roots with the original canonical
memo. Child calls are timed separately and removed from the
stop-table parent's time; the two reroll passes separately time
construction of hold expectations and choosing the maximum
for each dice histogram. Counts cover every memoized state.
The remaining time includes memoization, instrumentation,
root work and un-attributed overhead.

| Phase | Share of instrumented elapsed time |
| --- | ---: |
| Compare holds and stop values | 47.1% |
| Compute hold expectations | 18.4% |
| Construct stop tables, excluding child calls | 12.1% |
| Reduce first-roll expectations | 2.0% |
| Other | 20.4% |

Alternating the order of plain and instrumented builds reproduced
all 156 exact action numerators and 8,519,654 states across
the nine roots. Instrumented summed time was 5.9% higher, so
the shares identify a bottleneck rather than precise production
timings.

### Exact maximum over the lattice of legal holds

Every strict submultiset of a five-die roll is contained in at
least one of its distinct four-die parents. For smaller
histograms, cache the index of the largest hold value among
the histogram itself and the maxima from each parent. A
five-die histogram then compares only its four-die parents'
maxima and its own score-now value. This preserves Bellman
values and leaves the root's full legal action list and tie
handling unchanged. For the 252 roll histograms, one reroll
pass uses 1,260 value comparisons instead of 4,116.

`bash research/oracle-v58/run_hold_max_lattice_benchmark.sh`
checks four solved 12-turn and ten solved 13-turn positions
against the original scan, alternating timed build order.
A third checked build also compares both algorithms on every
individual reroll table. All **228 exact legal-action
numerators**, denominators and state counts matched.

| Roots | Summed baseline | Summed max-lattice build |
| --- | ---: | ---: |
| 4 at 12 turns | 77.3 s | 63.4 s |
| 10 at 13 turns | 490.7 s | 397.4 s |
| Total | 568.0 s | 460.8 s |

The new build was faster on 14/14 roots: **19% less time**
(1.23× speedup) on these offline runs. It is still opt-in and
does not by itself cut the number of states or extend exact
coverage. App unchanged.

Next freeze a resource-budget comparison on the previously capped
13-turn cases. With the verified faster maximization, test whether
a higher state budget buys more exact solves within an offline
time limit, while recording memory consumption. Match all newly
solved numerators against the slower reference under a separate
diagnostic time cap before reporting coverage.

### Matched resource budget for the eight hard 13-turn positions

`bash research/oracle-v58/run_thirteen_turn_budget.sh`
retests the eight frozen roots still capped at 2M states.
Both builds get 3M states and 120 s process wall time; only
the exact hold-max lattice flag differs. Build order alternates
by root. The test runs up to four pairs concurrently.

| 13-turn retry outcome | Prior legal-hold scan | Exact hold maxima |
| --- | ---: | ---: |
| Exact | 1 | 3 |
| State limit | 0 | 4 |
| Timeout | 7 | 1 |

The shared solve has identical action values and state count.
The faster method brought two further roots under budget; it
did not run faster on every individual retry. Along with the
prior frozen solves, the frontier now covers **13/18** roots.
Three new solves took roughly 69, 94 and 119 s by process wall
time. Peak observed RSS in the faster build was about 384 MiB
among completed (including state-limited) runs; timeouts have
no detached peak measurement. The baseline RSS maximum is
based on its one completed solve and is not comparable.

On [6,6,6,6,1] with no reroll, assigning 25 to Choice rather
than 24 to Sixes gains **0.24834 expected final BP** under
optimal continuation. This is the fifth strictly improved
position in the frozen 18-root sample. The fixed-width direct
build (`--reference`, separate 480 s diagnostic cap) confirms
all **50 action numerators**, denominators and state counts on
the three newly solved roots. No resulting rule was promoted.
This is small-sample offline coverage, not game-wide proof or
a proposed interactive budget. App unchanged.

Next freeze new 14-turn positions by reroll stage without
selecting for likely gains. Use the same 3M/120 s as a
diagnostic baseline, check the exact integer-depth bound
before extending the opt-in build, and report caps honestly.
Verify newly solved numerators against fixed-width direct
enumeration before interpreting any action gaps.

### Fourteen-turn exact reference frontier

`bash research/oracle-v58/run_fourteen_turn_holdout.sh`
tests 18 new V1 positions at 14 turns, six at each reroll
stage. Cases are selected before solving by seed and reroll
stage, not by whether V1 appears to be wrong. The research-only
nine-limb build has 576 bits for the conservative bound
`13 × 3 × 14 + 6 = 552`. It uses the exact hold-max lattice
with a 3M-state cap and 120 s process timeout.

| Rerolls remaining | Exact | State limit | Timeout | Strict upgrades over V1 |
| --- | ---: | ---: | ---: | ---: |
| 0 | 2/6 | 2 | 2 | 1 |
| 1 | 4/6 | 0 | 2 | 3 |
| 2 | 1/6 | 3 | 2 | 0 |
| Total | 7/18 | 5 | 6 | 4 |

For [4,5,3,1,5] with no reroll, scratching Straight instead
of assigning 10 to Fives gains **0.54552 expected final BP**
under optimal continuation. It preserves room for better
Fives scores even though the Straight category was still
intact. With one reroll on [6,6,4,4,5], scoring Choice for
25 is better than keeping the two fours and two sixes by
**0.04743 expected BP**. Two other cases change which dice
to keep (+0.05579 and +0.06066).
The fixed-width direct build on a separate 480 s diagnostic
cap reproduced **126 action numerators**, denominators and
state counts. Solved candidate roots took 63–99 s; peak
observed RSS was about 385 MiB including capped runs, with
no RSS measure from timed-out processes. This is partial
offline coverage, not an interactive policy or a game-wide
win. App unchanged.

Next audit whether the low Fives score versus scratch tradeoff
is repeatable. Predefine an eligibility stratum for borderline
positive Fives scores when the category's bonus remains possible,
and collect fresh late-roll V1 positions without selecting on
their exact results. Compare the best scratch and best positive
score separately so this example does not become an untested rule.

### Fresh 14-turn audit: low Fives score versus scratch

`bash research/oracle-v58/run_fourteen_turn_fives_audit.sh`
starts from 2,048 new V1 game streams. At 14 turns and no
reroll left, it selects V1 scoring 5 or 10 in Fives, with
two or more Fives slots, a physically reachable unpaid
65-point bonus before scoring, and a legal Straight scratch.
The predefined tight stratum requires more than 20 per
remaining Fives slot on average after scoring; the
less-tight stratum requires 20 or less. Eligibility occurred
on 76 and 37 streams respectively. The first eight of each
were frozen before their exact values were measured.

| Stratum | Exact | State cap | Timeout | Scratch beats every positive score |
| --- | ---: | ---: | ---: | ---: |
| Tight | 1/8 | 6 | 1 | 1 |
| Less tight | 2/8 | 4 | 2 | 1 |

The best scratch was Balut in all three solved positions.
It improved on V1 by **0.03936** and **0.54930 expected BP**
in two, but lost **0.05808** in the third. Straight was not
the best scratch in any and lost against V1 in two, by
0.28512 and 3.23129 BP respectively. In all three, V1 was
the best positive score. The fixed-width direct build matched
all **16 exact action numerators**, denominators and state
counts. Results apply only to the solved positions; with
13/16 unsolved there is no frequency or population claim.
Do not promote a rule to scratch Straight or Balut merely
because the Fives score is low. App unchanged.

Next compare fixed legal Balut and Straight scratches with V1
on an untouched prefix cohort. Use the same continuation dice
and keep the candidate effects paired; report selection
incidence, per-switch effects and overall average separately.
A cheap V1-continuation screen can identify useful board
features but is neither an exact result nor enough to promote
a policy. If it finds a reliable candidate, confirm using a
second independent sample with the exact final seven.

### Low Fives scratch rule: larger paired test and exact-ending confirmation

`bash research/oracle-v58/run_fourteen_turn_fives_transfer.sh`
reuses the frozen 14-turn eligibility predicate, not the
earlier exact labels. In 4,096 new V1 prefixes, 223 qualify,
with Balut scratch legal in 219. Each eligible prefix gets
128 matched future dice streams under V1 continuation.

| Scratch choice | Switches | Estimated BP per switch | BP including non-switches |
| --- | ---: | ---: | ---: |
| Straight on every eligible prefix | 223 | −0.80970 | −0.04408 |
| Balut whenever legal | 219 | −0.08683 | −0.00464 |
| Balut when only one slot is open | 87 | −0.28008 | −0.00595 |
| Balut with at least two open slots | 132 | +0.04054 | +0.00131 |

The last subgroup was exploratory despite a narrowly positive
unadjusted interval. The tight and less-tight Fives strata
both had negative average changes when scratching Balut
whenever legal. No broad rule was promoted.

`bash research/oracle-v58/run_fourteen_turn_fives_exact_confirm.sh`
then freezes only the multi-slot Balut switch. Of 3,072
independent prefixes it activated 95 times. The 48 paired
continuations per switch use V1 for intervening rounds and
integrate all final-seven dice exactly (8,732 distinct
values solved). Estimated difference was **−0.00842 BP per
switch** (approx. 95% interval −0.05186 to +0.03502), or
**−0.00026 per prefix** including non-switches. It was
positive on 37 and negative on 58 switch prefixes. These
are continuation estimates, not realized whole-game results.
The small discovery signal did not replicate with exact
ending; the candidate stays out of the prototype. App unchanged.

Next consolidate independently checked 12–14-turn action values
into an audit of V1's reroll-versus-score boundary: compare
the best hold, best positive score and best scratch separately
at each stage. Distinguish errors choosing *when* to stop
from errors choosing *which* dice to keep, and use exact
holdout data to decide what to test next, not to invent and
validate the same new rule on the same fixtures.

### Exact audit of stopping versus rerolling

`node research/oracle-v58/exact-stop-hold-audit.mjs --frozen`
consolidates the three untargeted 12–14-turn cohorts only.
It keeps unresolved roots visible and reconciles 27 solved
roots with their fixed-width direct action-value references.
The exact regret split is within chosen family, then
positive/scratch while stopping, then stopping/rerolling.
Each step widens the allowed action set, and the sum equals
best overall minus V1 in integer numerators.

Of 60 positions, 39 solved and 16 had a strictly better
move. Among the 26 solved roll positions where rerolling was
legal, all V1 choices were rerolls. The best hold stood above
V1's hold in 10; stopping beat **every** hold in two, both
on the last reroll with [4,4,5,6,6] and the option to score
Choice 25. One position had both a hold-selection and a
stop-timing error. Five further final-roll positions had
a scoring or scratch improvement. These are counts among
solved roots, not estimates of mistake rates across the game.

### Fresh Choice 25 stop-vs-hold audit

`bash research/oracle-v58/run_choice25_stop_audit.sh`
takes the first four fresh V1-reroll positions per horizon
(12, 13 and 14 turns left) with that same roll, one reroll
remaining and an open Choice slot. Selection does not depend
on the exact solver's result. At 3M states and 120 s, eight
of 12 solve (4/4, 2/4, 2/4). Scoring Choice 25 is strictly
optimal in seven of those eight, ahead of the best hold by
0.03908–0.11727 expected BP. In the remaining solved
14-turn position, holding the two fours and two sixes is
better by 0.04856 BP. The exact action values all reproduce
with fixed-width direct enumeration. Do not blanket-override
V1: one confirmed loss and four capped cases remain.
The app is unchanged.

Next measure how often this position arises on another
untouched prefix cohort. Compare choosing Choice 25 to the
V1 hold on matched future dice, with the exact final seven
integrated, and report conditional gain separately from
overall gain including zero on non-triggering positions.
Keep it diagnostic; do not promote on these eight labels.

### Choice 25 transfer with an exact final seven

`bash research/oracle-v58/run_choice25_stop_transfer.sh`
freezes the narrow rule from the stopping audit: score
Choice 25 rather than reroll [4,4,5,6,6] with one reroll
left at 12–14 turns and an open Choice slot. Among 6,144
fresh V1 prefixes, 97 games qualify (1.58%, with one repeat
beyond the first trigger). Compare the switch at the first
trigger only, with the same future dice. The V1 arm uses
the last reroll and plays out scoring under V1; the trial
arm stops immediately. Both follow V1 thereafter until
the exact final seven before-roll value. The harness
checks both routes against the independent suffix replay
on the first and last continuation for every prefix.

The 4,656 paired continuations (48 per prefix) integrated
8,449 distinct exact ending values. Estimated gain was
**+0.14927 BP/switch** (approx. 95% +0.11148 to +0.18707,
80 positive versus 17 negative prefix means), or
**+0.00236 BP per tested game** including non-switches
(approx. +0.00160 to +0.00311). Conditional means were
+0.17562 at 12 turns (24 cases), +0.09861 at 13 (33),
and +0.17526 at 14 (40). The final seven are integrated,
but intervening dice are sampled and actions use V1, so it
is neither a realized whole-game uplift nor globally optimal
play. The average benefit does not rule out individual losses.

Next keep the same rule and scout a larger set of untouched
matched games before making any policy change. Realize the
dice all the way through the exact final seven and solve
both arms only on first-trigger games; every non-trigger
has a known identical output. Recheck legal early stopping,
do not allow additional switches after the first, and
report wins, ties, losses and per-game score with uncertainty.
App unchanged.

### Choice 25 in 16,384 untouched full-game pairs

`bash research/oracle-v58/run_choice25_stop_whole_games.sh`
keeps the rule and exact ending from the continuation test.
A V1-only scan finds the first eligible switch. In each of
the 283 triggering games, run both policies with identical
dice all the way through the exact final seven. Validate
the initial common trace, the legal score-now action on
the second roll, and that no later switch occurs. Non-
triggering games have a zero paired difference by
construction; a separate rescan reproduces the incidence.
All 4,549 deep and 6,093 short distinct ending calls were
exact. This test isolates the stop rule; other experimental
midgame rules are not stacked.

| Measure | Observed difference vs V1 with the same exact ending |
| --- | ---: |
| Triggered | 283 / 16,384 (1.73%) |
| Big Points per triggered game | +0.26855 (approx. 95% +0.05633 to +0.48077) |
| Big Points per game, including non-triggers | **+0.00464** (approx. 95% +0.00094 to +0.00834) |
| Higher / same / lower | 78 / 16,262 / 44 |

A favorable mean for this narrow rule transferred to actual
final scores, but the average difference is small and the
rule can lose on individual boards. It is not proof of
global optimality, a result for broader reroll timing, or
an app deployment. No live code was changed.

Next prototype an offline per-action report for the player:
show expected final Big Points and the gap to the best
evaluated option, before rounding. Clearly separate exact,
bounded and estimated results, include all legal actions,
and avoid declaring a winner from overlapping uncertainty
intervals. Validate against native stop/hold references and
test exact ties and very small gaps. Keep the report in the
research draft without integrating it into the live app.

### Player-facing per-action Big Points report (offline prototype)

`node research/oracle-v58/action-impact-report-demo.mjs`
generates [Danish examples](action-impact-report-examples.md)
from real score/hold values. The report lists each legal
category choice, scratch and unique dice hold. It shows
expected final Big Points and the amount behind the best
choice, not immediate Small Points or the number of Big
Points gained on the current move. The report model is
separate from app rendering and from the choice policy.

* **Exact:** Keep a rational value per action, order it
  before rounding, mark exact ties, and report a positive
  gap smaller than 0.01 as “<0,01”.
* **Bounded:** Show the proven full-game interval, widening
  it when rounding. For action i its gap is between
  max(0, max other lower − own upper) and
  max(0, max other upper − own lower).
  “Optimal” appears only when the own lower bound reaches
  every other upper bound. An interval is not a forecast.
* **Estimated:** Use common future dice streams and the
  same V1 continuation for every legal action. Label the
  continuation and marginal sampling intervals, and show
  the gap to the highest estimate, not the global optimum.
  Paired descriptive uncertainty is available for diagnostics;
  the selected leader is never marked optimal from a sample.

The exact demo is the 14-turn position with [4,4,5,6,6]:
**5.19** final expected BP for Choice 25 vs **5.14** for
keeping both fours and both sixes. The tests reproduce all
306 archived native reference values from the 14-turn and
Choice 25 audits and cover exact ties, tiny gaps, overlapping
intervals, missing or incorrect actions, and deterministic
estimates. No live app integration.

Next calibrate the estimated report against frozen exact
positions not used to fit a policy. Measure leader regret
and how often action rankings change when doubling sampled
dice; compare basic V1 continuation with incorporating the
exact ending where affordable. Separate Monte Carlo noise
from forecast bias under the chosen continuation.

### Calibration against independently checked 12–14-turn values

[Reproduce with the calibration runner](action-impact-calibration.mjs)
and compare the [frozen summary](action-impact-calibration-results.json).
This audits all 27 available independently cross-checked standard
holdout positions (482 legal actions); it excludes targeted fixtures.
The solved and cross-checked subset is not representative of all boards.
All actions share fair dice streams within a position. The 128- and
256-path runs are prefixes of the 512-path run; they are not independent
replications. Leader regret is the exact expected BP gap from the
chosen move to a mathematically best move on the same board.

| Sampled paths per action | Highest estimate is exactly optimal | Mean exact regret | Mean estimate minus exact final BP | Misordered or tied pairs with exact gap ≥0.05 BP |
| ---: | ---: | ---: | ---: | ---: |
| 128 | 16/27 | 0.05486 | −0.67149 | 571/3,726 |
| 256 | 18/27 | 0.04336 | −0.69592 | 378/3,726 |
| 512 | 20/27 | 0.02124 | −0.71928 | 175/3,726 |

The live V1 choice averaged 0.06179 exact regret on these same boards.
The 512-path leader still did worse than the V1 choice on four boards;
eight leaders changed from 256 to 512 paths. This is diagnostic evidence,
not a new move policy or a whole-game result. Ranking improved with
sampling, but absolute estimates did not approach optimal-play values
on this set: the 512-path nominal sampling intervals contained just
5/482 optimal-play values. That is not a failure of interval coverage
for the V1 continuation mean; the reference plays optimally from the
next decision, while the estimator follows V1. Do not label the latter
as expected BP under optimal play or use the sampling interval to
certify a winner.

Next compare matched paths for V1 throughout versus V1 to a shared
exact final seven, with every legal action on a small, predeclared
subset of these reference positions and 32–64 paths per action.
Verify the forced-action transition into the ending (including two
rerolls), cache identical boundary boards, and report which gaps improve
without weakening the continuation label. No live app integration.

### Hybrid action-impact calibration with the exact last seven

[Run the comparison](run_action_impact_hybrid_calibration.sh)
against the [frozen output](action-impact-hybrid-calibration-results.json).
Predeclared selection: lowest cross-checked standard fixture seed in
each roll stage at 12 and 13 turns, six boards and all 116 legal actions.
32 shared dice paths per action, with identical V1 decisions up to the
turn before the last seven. At the seven-turn boundary, either continue
V1 on the remaining dice or integrate them exactly before any are
rolled. The hybrid still follows V1 between the forced action and the
boundary; these are sampled policy values, not solved root values.

| Measure against optimal play at the root | V1 through finish | V1 + exact last seven |
| --- | ---: | ---: |
| Mean absolute error, final BP | 0.908 | 0.435 |
| Mean absolute error, difference between two actions | 0.222 | 0.106 |
| Mean nominal sampling interval width, BP | 1.456 | 0.789 |
| Exactly optimal leaders | 3/6 | 3/6 |
| Mean exact regret of the leader, BP | 0.055 | 0.034 |

All 1,214 distinct turn-start values across 3,712 forced-action paths
solved exactly. Boundary checks cover immediate scoring, scratching and
both reroll stages; refactored full V1 replay reproduces the fixed
whole-game trace and the same final Big Points. The estimated score and
estimated differences both got closer to exact labels on this small
sample. Three leaders changed, but the count of optimal leaders was
unchanged. This does not justify a new ranking policy or app integration.

Next test an untouched set of cross-checked boards at a comparable
compute budget. Compare exact four versus seven as ending evaluators
and measure wall time per position along with pairwise gap accuracy.
Keep the ability to display “too close to call” when estimated options
overlap. No changes to the live app.

### Independent exact-ending depth and runtime tradeoff

[Reproduce the 0/4/7 comparison](run_action_impact_tail_tradeoff.sh)
or inspect its [snapshot](action-impact-tail-tradeoff-results.json).
This used eight disjoint 12–14-turn positions from the cross-checked
standard fixtures, excluding the previous hybrid pilot, and all 127
legal actions. Each method used the same first 8, 16 or 32 sampled
paths per action, with V1 playing until the applicable cutoff.
Each offline worker rotated the order of the three variants; elapsed
time includes V1 replays and native process startup, under concurrent
load. Timings are neither device latency nor equal-time comparisons.

| 32 paths per action | V1 through finish | Exact final four | Exact final seven |
| --- | ---: | ---: | ---: |
| Mean absolute error in final BP estimates | 0.657 | 0.442 | 0.284 |
| Mean absolute error in differences between actions | 0.198 | 0.150 | 0.117 |
| Optimal leaders | 4/8 | 3/8 | 3/8 |
| Mean exact regret of the leader, BP | 0.066 | 0.084 | 0.046 |
| Median offline wall time per position | 0.86 s | 4.62 s | 52.97 s |

The direction of the previous impact-accuracy finding replicated, but
not a higher count of optimal recommendations. More exact ending
turns gave more accurate differences at the same path count but
increased measured wall time sharply. Even seven with eight paths
took 13.51 s median for 0.167 BP mean gap error, versus 4.62 s
and 0.150 BP for four with 32 paths. The current native-per-call
hybrid is therefore a research comparison, not a responsive app
solution. The especially small number of boards does not justify
universal 0.1 BP precision or choosing a final app configuration.

Next profile boundary evaluation: measure native solve time separately
from subprocess overhead and repeated boundary work; if startup is
material, test solving multiple boundary boards per process without
altering any exact integer value. If DP dominates, measure whether
equivalent board signatures or a calibrated shallow evaluator recover
the runtime. Keep estimate labels and avoid live app edits.

### Profile of the exact turn-start evaluator

[Profile code](action-impact-boundary-profile.mjs) and
[results](action-impact-boundary-profile-results.json) cover the eight
depth-tradeoff fixtures with the first 16 paths for each legal action.
Each boundary is exact, with the original full-scorecard cache.
Reported solver time is measured inside the native process after
initialization. The outside-solver call residual includes JS input
validation, process startup, initialization, response serialization
and scheduling contention. Percentages use summed worker elapsed
time, not elapsed time of the concurrently running whole job.

| Where time went | Exact final four | Exact final seven |
| --- | ---: | ---: |
| In native solve | 44.4% | 95.6% |
| In call, outside native solve | 37.1% | 3.4% |
| Outside call (replay, cache, orchestration) | 18.5% | 1.1% |

A future-only board signature retained the compact native root shape:
remaining slots, live thresholds, surviving filled-category bonuses,
and the Small Points bonus phase (or permanently locked marker).
The module subtracts secured Big Points before comparing entries, then
adds them back for each board. Every duplicate was checked against a
separate exact calculation, including 24 cases with different secured
points. Raw board counts 827/835 fell to 784/804 across four/seven
turns. Those avoided calls accounted for just 2.9%/2.6% of measured
elapsed worker time; the experiment did not time a new cached route.

Process batching alone is unlikely to make the exact-seven estimator
interactive. Test reusing the exact incremental DP memo across
multiple boards of the same depth in a bounded native process, rather
than sharing only complete root values. Check integer numerator
parity and cap behavior before treating a timing improvement as real.
The four-turn route has more overhead headroom. No live app changes.

### Reusing exact subproblems across turn-start boards

[Batch adapter](exact-boundary-batch.cpp),
[reproduction](run_action_impact_boundary_batch.sh), and
[results](action-impact-boundary-batch-results.json).
This is an opt-in offline wrapper, not a change to the single-board
solver. Each board requests the complete exact legal slate plus a
turn-start expectation. Cold and shared modes use identical batches in
the same order and both pay one process startup. Cold clears the memo
before each request; shared keeps incremental reward values indexed by
the existing compact state, capped at 200,000 stored states with a
100,000-new-state budget per board. It clears on a depth change, before
the cap reservation would be exceeded, and after a capped solve; a
capped request has no fallback value. Root accrued rewards remain
separate. Restart tests forced a cap in each fixture/depth pair and then
reproduced the exact result on the next request.

| Exact ending | Boundary boards | Cold/sharing new DP states | Summed cold/sharing batch elapsed | Speedup |
| --- | ---: | ---: | ---: | ---: |
| Four turns | 827 | 334,120 / 92,061 | 6.74 / 2.36 s | 2.85× |
| Seven turns | 835 | 9,456,417 / 3,177,638 | 223.44 / 75.53 s | 2.96× |

All 1,662 turn-start numerators and all 56,519 per-action numerators
matched cold results precisely. Another 32 turn-start results matched
the independent per-process wrapper. Peak recorded shared memo size
was 112,206 states. These timings are summed worker times for the
16-path batch and exclude rollout generation, so they are not app
latency. The seven-turn route is still slow on some boards.

Next test whether the faster four-turn adapter can screen early or
midgame alternatives and whether the most promising switches replicate
under the seven-turn continuation. Keep the candidate filter frozen
and the confirmation dice independent, then use matched whole games
before proposing any new policy. No changes to the live app.

### Frozen early and midgame screen with exact boundary confirmation

[Reproduce](run_early_exact_boundary_screen.sh) or inspect the
[fixture and outcomes](early-exact-boundary-screen-results.json).
Twelve opening first rolls, twelve actual V1 scoring decisions at
22 turns, and twelve at 18 turns, using a distinct initial seed per
root. Every legal scoring and reroll action shared the same 32
sampled paths and V1 play up to an exact four-turn endpoint.
The highest challenger against V1 had to clear +0.10 BP and a
positive nominal paired lower bound. Before looking at outcomes,
the one nominated action per qualifying board was set to replay
with 64 independent paths and exact final seven, requiring a
positive lower bound and +0.05 BP. This is a fixed-action diagnostic,
not a new policy. The screen interval is descriptive after selection.

| Turns left | Legal actions tested | Nominees | Independently confirmed |
| --- | ---: | ---: | ---: |
| 28 | 332 | 2 | 0 |
| 22 | 125 | 0 | 0 |
| 18 | 148 | 0 | 0 |

All 10,074 distinct screen boundary evaluations and 225 distinct
confirmation endpoints solved exactly, with no silent fallbacks.
Opening seed 295000000 estimated +0.471 in the screen then +0.191
with the exact-seven continuation (nominal −0.142 to +0.523);
seed 295000011 moved from +0.999 to −0.327 (−0.862 to +0.208).
Do not promote either. No results from played full games or live
app changes.

Next freeze the two opening contrasts and use more informative
paired paths (stratify immediate replacement dice, or increase the
fresh pair budget). Compare exact-four and exact-seven continuation
on the same dice paths to distinguish sampling variance from the
choice of endpoint. Do not equate any fixed-position gain with a
generally better opening rule.

### End-to-end Big Points report with shared exact endings

The [offline report](hybrid-action-report.mjs) now includes the
shared batch evaluator. It renders all legal choices with expected
final BP, difference from the highest estimate, and marginal and
paired descriptive sampling uncertainty in the report data. The
Danish output says that V1 plays up to the exact ending; it does not
mark the estimated leader optimal.

[Reproduce](run_hybrid_action_report_benchmark.sh) or see the
[measured output](hybrid-action-report-benchmark-results.json).
Same eight boards, all 127 legal actions, 32 paths each and the same
streams as the depth tradeoff. The timed interval includes legal
actions, V1 replay, exact boundary integration, ranking and rendering.
Cold single-process-per-board and shared batch directions produced
identical exact-value digests, reports and rendered text. The measured
pairwise error and optimal leader counts also reproduced the archived
depth tradeoff. Eight workers with a rotating order; not app latency.

| Ending | Cold median | Shared median | Slowest shared | Mean gap error | Optimal leaders |
| --- | ---: | ---: | ---: | ---: | ---: |
| Exact last four | 4.48 s | **0.99 s** | 1.28 s | 0.150 BP | 3/8 |
| Exact last seven | 53.75 s | **19.55 s** | 33.63 s | 0.117 BP | 3/8 |

This is a full report speedup, not merely a solver batch speedup.
Four exact ending turns are a plausible latency candidate on the
test computer, but with worse estimates. Seven is still too slow
for a routine request. Neither is deployed or shown to improve
visible recommendations. Check more independent boards and actual
device usage before deciding on an integration approach.

Keep the priority on better decisions: the two frozen opening
contrasts from the last screen still need matched four/seven
continuation estimates on more informative fresh dice. Keep the
earlier 36-position pilot separate from these follow-up tests.

### Stratified replay of the two frozen opening contrasts

[Reproduce](run_opening_stratified_endpoints.sh) or inspect the
[fixture and outcomes](opening-stratified-endpoints-results.json).
No new action selected from these results. Freeze the two nominated
holds and the corresponding V1 holds. Each position enumerates
36 equally weighted pairs of first-reroll innovation faces at
two die positions released by at least one arm, prioritizing shared
positions. Sixteen fresh paths per stratum (576 per position) provide
the remaining dice; both endpoint depths use the same path for each
pair. Standard errors are computed from within-stratum paired
variance. Each leaf at four or seven is exact, but earlier V1 play
and the finite sample mean these are not exact opening values.

| Opening fixture | Gain with exact final four | Gain with exact final seven | Seven minus four |
| --- | ---: | ---: | ---: |
| 295000000 | −0.096 | −0.092 (−0.218 to +0.034) | +0.004 |
| 295000011 | +0.045 | +0.073 (−0.100 to +0.246) | +0.028 |

There were 4,022 exact boundary evaluations summed across both
depths, roots and worker batches; no fallback. The matched endpoint
differences are small on both fixtures and neither interval excludes
zero. Large positive screen estimates did not persist at either
depth. Neither opening override qualifies. This rules out advancing
these two candidate rules on this evidence, not the possibility of
improving opening play.

Next use the more efficient endpoint to revisit a prespecified
middlegame scoring or reroll comparison on new independent roots.
Report context-dependent failures and avoid retuning to these
opening fixtures. Live app unchanged.

### Matched midgame acceptance with and without the exact final four

[Reproduce](run_midgame_boundary_confirm.sh) or inspect the
[holdout positions and results](midgame-boundary-confirm-results.json).
On 120 new V1 game prefixes, the frozen feasible-schedule screen
nominated nine category switches at the first qualifying 12–16-turn
scoring decision. Both acceptance methods used the same 96 paths and
the same +0.05 BP floor and nominal paired lower bound: either V1 to
the end, or V1 followed by an exact four-turn endpoint. All nine,
including rejects, were evaluated on 128 new paths with the same
exact seven-turn ending. This is measured conditional on sampled
game prefixes, not a played whole-game benchmark.

| Initial evaluator | Accepted | Independently positive at seven | Expected BP per tested prefix |
| --- | ---: | ---: | ---: |
| V1 through finish | 3 | 3 | +0.00910 (−0.00173 to +0.01993) |
| Exact final four | 3 | 3 | +0.00826 (−0.00207 to +0.01859) |

Two accepted moves overlapped. Each method found one other supported
switch the other missed; three other nominees were positive in
validation but were passed over by both. All 3,939 exact boundary
queries succeeded. Neither method is proven better across games,
and the exact-four screen did not outperform the simpler screen on
this sample. Keep the current policy unchanged.

Next freeze a larger independent sample and compare the old V1
screen and exact-four screen, plus a prespecified union or direct
seven-turn screen under its own independent validation. Evaluate
the acceptance rule unchanged on paired full games before promotion.

### Independent replication of the two midgame acceptance screens

[Replication artifact](midgame-boundary-replication-results.json);
run `bash research/oracle-v58/run_midgame_boundary_confirm.sh --replication`.
The original 120-prefix pilot remains unchanged. This used 360 fresh
prefixes, same frozen nominee and acceptance criteria, distinct seeds
and paths, and no new fitted thresholds. The prespecified union
accepts a nominated move if either evaluator accepts it, and the
intersection requires both. Every nominee received the same independent
128-path evaluation with an exact final seven, irrespective of acceptance.

| Acceptance rule | Chosen / positive validation mean / positive validation interval | Conditional expected BP per tested prefix |
| --- | ---: | ---: |
| V1-only | 12 / 12 / 11 | +0.01119 (+0.00452 to +0.01785) |
| Exact four | 13 / 13 / 13 | +0.01253 (+0.00549 to +0.01957) |
| Union | 14 / 14 / 13 | +0.01298 (+0.00589 to +0.02006) |
| Intersection | 11 / 11 / 11 | +0.01074 (+0.00412 to +0.01736) |

27 nominees, 11,942 exact boundary evaluations and no fallback. The
exact-four minus V1 screen difference was +0.00134 BP per tested
prefix (nominal −0.00129 to +0.00398). Union minus V1 was +0.00179
(−0.00069 to +0.00427). All are simulated continuation expectations
on earlier V1 prefixes, not realized gains. The larger cohort supports
screening individual moves, but does not establish that the exact-four
or union screen beats the simpler screen.

Next freeze the union and V1-only screens on wholly new paired full
games, without validation-stream information reaching the live
decision. Both arms share the same exact last-seven policy. Record
game-level effects including zero for non-triggers; keep the two
comparisons separate (each versus base, and union minus V1 screen).
No live app changes.

### Realized paired games for the frozen midgame screens

[Reproduce](run_midgame_boundary_full_games.sh) or inspect the
[game outcomes](midgame-boundary-full-games-results.json). The
960 wholly new games use independent screening streams and
the same actual dice across arms. The control follows V1 up to the
exact seven-turn endgame. The union switches one nominated scoring
decision if either frozen screen accepts; V1-only and exact-four
are its respective subsets. For unchanged seeds both arms are
identical by construction, so their difference is zero without a
redundant exact replay. Every changed seed verified the same
scorecard and dice up to the switch and completed without tail fallback.

| Comparison | Changed games | Realized BP per game | Higher / same / lower |
| --- | ---: | ---: | ---: |
| V1 screen vs control | 20 | +0.01250 (+0.00134 to +0.02366) | 8 / 950 / 2 |
| Exact-four screen vs control | 24 | +0.01563 (−0.00131 to +0.03256) | 8 / 949 / 3 |
| Union vs control | 25 | +0.01667 (−0.00039 to +0.03372) | 9 / 948 / 3 |
| Union minus V1 screen | 5 | +0.00417 (−0.00875 to +0.01708) | 1 / 958 / 1 |

53 nominations, 10,096 exact screen boundary values and 993 distinct
exact gameplay decisions on changed seeds. Only the V1 screen
against the shared control had a positive nominal interval in this
cohort. The union's positive additional point estimate was driven
by a single +6 game offset in part by a −2 game; do not conclude
superiority. This is separate from the previous 360-prefix estimate.
No live app changes or new recommendation.

Next replicate without tuning on these outcomes, checking the
V1-only effect and the union's incremental advantage as distinct
comparisons. Preserve the same exact tail on both arms.

### Independent realized-game replication of the frozen midgame screens

[Held-out cohort](midgame-boundary-full-games-replication-results.json):
run `bash research/oracle-v58/run_midgame_boundary_full_games.sh --replication`.
All decision thresholds, the 96 selection paths, and the same exact
last-seven control were frozen; only the 2,400 game and rollout seeds
changed. The [aggregate check](midgame-boundary-game-aggregate.mjs)
rebuilds each comparison from both completely disjoint outcome cohorts,
including the unchanged games, rather than averaging confidence intervals.

| Rule vs shared exact-tail control | Replication, 2,400 games | Pooled, 3,360 games |
| --- | ---: | ---: |
| Simpler V1-continuation screen | +0.00583 (−0.00524 to +0.01691) | +0.00774 (−0.00079 to +0.01627) |
| Exact-four continuation screen | +0.00792 (−0.00257 to +0.01840) | +0.01012 (+0.00120 to +0.01904) |
| Union | +0.00708 (−0.00432 to +0.01849) | +0.00982 (+0.00033 to +0.01931) |
| Union minus simpler screen | +0.00125 (−0.00146 to +0.00396) | +0.00208 (−0.00208 to +0.00625) |

None of the replication intervals excludes zero. The two positive
pooled intervals are nominal comparisons, not evidence that the
broader screens beat the simpler one. In the pooled incremental
comparison, four games scored higher, three lower, and 3,353 tied.
The +7 total BP incremental effect included one +6 game; without it,
the mean is +0.00030 BP. There were 2,700 exact changed-game decisions
and 25,670 distinct exact screen values in replication, no fallback.
Keep all three as research policies. Do not mix these small marginal
effects with the documented exact endgame gains. Live app unchanged.

Next separate the midgame shortlist from the search for wider
improvement. Test an independently defined high-incidence decision
or accelerate exact earlier coverage. Do not repeatedly retune the
frozen scoring gate on these two whole-game cohorts.
