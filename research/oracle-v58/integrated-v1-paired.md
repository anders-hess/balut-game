# End-to-end paired pilot: frozen Oracle v2 candidate vs unchanged v1

Base c24e6ab1b746dcfa7ac9abc2170664bea28bba64. Prelocked budget-limited first pilot: 32 fresh games, seeds 4258831000–4258831031; four contiguous shards of eight. Each arm uses the same fixed-index physical dice innovations, from first roll to final scoring, on its own actual scorecard. No decisions can see later actual dice.

* **v1:** standard app `recommend` top action throughout all 28 turns.
* **tail7:** v1 policy through 21 turns, then exact advice in all legal action classes for the final seven.
* **candidate:** same exact seven-turn solver, plus three gated category interventions at v1 stops on the respective trajectory; positive-to-positive frozen afterstate scoring at 22–24 turns (0.10 margin; no second choice if proposed top is scratch), the frozen pooled 16-scenario positive scorer at 15–18 turns (0.25 BP margin; exact category at five-turn v1 stop and optimal final four within the forecasting rollouts), and the validated exact-first category window at 10/9/8. Other moves before the final seven use v1. The actual opening and midgame models are unchanged from the prior factorial test; policy scenario streams are separate from played dice and locked to 4237831000 + 64i + 16(18−t).

The 10/9/8 category scorer uses up to 250,000 states and 180 seconds per scored successor. It picks a certified top only when it strictly improves on v1, and defaults to v1 when unresolved or tied. In the final seven, native exact continuation compares all legal actions at each actual decision and keeps v1 on ties, otherwise plays the same deterministic first maximum as the existing deep benchmark. State cap 100,000 and timeout 120 seconds per decision; any resource-limited decision falls back to v1 and is recorded. Exact scores include accrued and future Big Points, including total-small bonus. No model retuning. First game in each shard asserts exact action parity between the regular v1 entrypoint and the cached research implementation for the reached positions, and checks cold vs shared endpoint integers. The v1 and tail7 arms must reach the same seven-turn card value. When a candidate made no earlier change, its realized final score and endpoint must match tail7.

Primary outcome is **actual final Big Point difference against unchanged v1**. A secondary, less noisy endpoint contrast compares candidate and tail7 using the two arms' appropriate exact optimal expected scores at the seven-turn boundary. The latter is not a comparison of absolute expected versus realized scores. Sampling intervals are nominal paired t intervals and are not corrected across comparisons.

```sh
bash research/oracle-v58/run_integrated_v1_paired.sh > /tmp/integrated.jsonl
cmp /tmp/integrated.jsonl research/oracle-v58/integrated-v1-paired-results.jsonl
python3 research/oracle-v58/integrated-v1-paired-summary.py /tmp/integrated.jsonl
```

## Results (32 paired games)

| Contrast | Mean BP gain | Nominal paired 95% interval | Better / worse / equal |
|---|---:|---:|---:|
| Candidate vs unchanged v1, realized | +0.46875 | [−0.25803, +1.19553] | 13 / 4 / 15 |
| Exact tail only vs unchanged v1, realized | +0.06250 | [−0.35653, +0.48153] | 6 / 5 / 21 |
| Candidate vs exact tail only, realized | +0.40625 | [−0.40181, +1.21431] | 14 / 5 / 13 |
| Candidate vs exact tail only, integrated seven-turn endpoint | +0.45427 | [+0.08342, +0.82511] | 22 / 9 / 1 |

Realized mean final BP was 8.03125 for v1, 8.09375 for exact tail alone and 8.50 for the candidate. The worst candidate outcome vs unchanged v1 was −6 BP on seed 4258831007. The largest deficit on the less noisy common-tail endpoint was −0.99510 on seed 4258831030. All 636 (tail7) and 635 (candidate) final-seven decisions were solved exactly; no fallback. At 10/9/8 the candidate solved 95 of 96 category choices exactly; one used v1 fallback with ten turns remaining. The candidate made three opening, 28 midgame and 26 pre-tail exact category switches.

The primary interval crosses zero; **this does not establish that the package beats deployed v1 over a full game**. The common-tail endpoint is encouraging but aggregates all three preceding category interventions on a small cohort. It does not show that the opening or midgame hold, stop or scratch advice is better; those remain v1. The next test is a locked larger replication, with an explicit category-window-plus-tail control or other fixed component contrasts to avoid inferring phase improvements from one aggregate. Keep the candidate off the live app.

The first line per shard matched a separate process rerun byte for byte, including the actual realized scores, endpoint numerators, exact choice counts, and category decisions.
