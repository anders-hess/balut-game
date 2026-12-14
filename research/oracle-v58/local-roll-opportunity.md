# The best remaining option on the next initial throw

The matched scratch audit found that ordinary short lookahead was too noisy
to nominate a safer cross-out. This test tries a deterministic board-level
feature instead. For each low-score successor (at most 12 Small Points),
enumerate the 252 unordered five-dice throws with their exact multiplicities
out of 7,776. For any throw consider the **maximum**, not sum, of the open
rows' opportunity utilities: only one field can be used. The feature is the
weighted mean of this maximum. By comparing successor states, it captures
whether using a slot now removes a useful fallback on a common future throw.

The utilities are deliberately simple proxies. A sum field earns up to its
Big Point reward in proportion to the fraction of its remaining gap that
the throw would close. Impossible thresholds get zero, including if this
particular score makes the threshold impossible. A live filled row has
per-success utility equal to its reward divided by remaining slots; a
scratched one is dead. An available Balut earns its actual two points.
The feature ignores the future Small Point bonus, subsequent rerolls, and
play beyond the next initial throw. Exact throw weights do **not** make this
an exact estimate of eventual Big Points.

Use the frozen combined model (including late score bridges) as incumbent.
Change only category at a stop with no rerolls left; both immediate scores
must be 0–12. As safeguards, alternatives may be at most 0.08 below the
incumbent's v1 BPIV and must increase the proxy by more than 0.06.
Those constants were fixed before testing. The candidate doesn't use the
experimental eight-turn exact selector; all arms use the common exact
seven-turn terminal value. The benchmark includes unchanged v1,
the frozen incumbent, and the new rule isolated in opening (22–28), midgame
(12–21), or both. Compare gains to the incumbent within paired games.

```sh
node research/oracle-v58/local-roll-opportunity.mjs /path/to/integer-batch
```

## Whole-game results

2,048 fresh games (seeds 926501000–926503047), 3,784 canonical
boundary endpoints across workers, and 16 matching cold controls.

| Window | Changed games | Switches | Incremental expected BP, approx. 95% paired interval | Higher / lower / equal |
|---|---:|---:|---:|---:|
| opening | 3 | 3 | -0.00091 [-0.00358, 0.00177] | 2 / 1 / 2045 |
| midgame | 82 | 95 | -0.00251 [-0.01114, 0.00611] | 42 / 36 / 1970 |
| combined | 85 | 101 | -0.00351 [-0.01250, 0.00549] | 43 / 38 / 1967 |

The unchanged incumbent alone was +0.24086 [0.18102, 0.30069] vs v1
with the same seven-turn tail. The new feature with both windows was
+0.23735 [0.17695, 0.29775] vs v1. The incumbent's gain is **not**
evidence of an improvement from the new feature. The new rule barely
activated in opening and had a negative, uncertain increment in
midgame. Do not retain it. A more promising way to use shared option
competition is to train a multi-turn continuation model, rather than
rank solely on one observed-offer proxy.

## Clear distinction: local loss versus sampled whole-game loss

The worst tested pairs were −2.686 in opening (Fours 8 → Fives 10)
and −3.845 in midgame (Sixes 12 → Fives 10). These are realised-prefix
contrasts with exact tails, not true losses for those two choices.
In 128 new matched continuations each, with frozen incumbent after the
forced score, the local estimates were −0.08781 [−0.35556, +0.17993]
and +0.16889 [−0.01671, +0.35449], respectively. Four cold checks matched.
Neither full-prefix downside was confirmed as a clear conditional loss,
but the audit also does not justify admitting the rule.

Reproduce that audit with the same command and the extra flag `--audit`.
