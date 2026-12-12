# Player-facing exact Big Point impact versus v1 (research)

Extends the existing exact report and Danish renderer. For each legal score,
scratch and hold, report the expected final Big Points, gap to best, and signed
difference from the actual v1 recommendation on this board. Each value answers
"take this action now, then play optimally." The reference is **not** the
expected score of an entire v1 game. Immediate Small Points remain part of
the action label, not the value used to rank actions.

All differences and rankings use the original integer numerators under one
denominator. Only the displayed numbers are rounded, independently, to two
places. A small nonzero delta is explicitly signed and marked below 0.01;
a true tie is zero. When v1 is tied for optimal, preserve its recommendation.
Incomplete, approximate, or invalid results cannot supply exact point impacts.
On a timeout, state limit, or position beyond the exact window, the report
shows only the clearly labeled v1 fallback, with no numerical rankings.
No change to the live app, main, or draft PR.

## Example

Seed 4259251032, first roll with nine turns left, dice 1–2–2–4–5:

| Action | Expected final BP | Difference from v1 |
| --- | ---: | ---: |
| Keep 1, 2, 4, 5 (proved optimal) | 9.06 | +0.18 |
| Keep 2, 4, 5 | 9.04 | +0.16 |
| Keep 5 (v1 recommendation) | 8.88 | 0.00 |
| Keep 2, 4 | 8.88 | −<0.01 |

The unrounded lift of the best action is about 0.17502 BP. It is an expectation,
not a promise for the next game. The two displayed 8.88 values are not tied
in the exact data.

## Reproduce

From this directory (Node 24.24 and g++ with C++20):

```sh
out=$(mktemp -d)
g++ -O3 -std=c++20 -DORACLE_EXACT_INTEGER -DORACLE_COMPACT_REWARD_STATE \
  -DORACLE_EXTENDED_INTEGER -DORACLE_HOLD_LATTICE -DORACLE_DEPTH_LIMBS \
  ../oracle-v47/exact_reachable.cpp -o "$out/native"
ORACLE_NATIVE="$out/native" node --test exact-impact-vs-v1.checks.mjs action-impact-report.checks.mjs
node exact-impact-vs-v1-demo.mjs "$out/native"
node exact-impact-vs-v1-demo.mjs "$out/native" 4259251032 9 1
```

15 checks passed, including live calls to the research solver at 8, 9 and
10 turns, action-set parity, a real resource cap, a one-action negative-score
position, tie handling, and backwards compatibility of bounded/estimated
reports. These are integration checks, not evidence that 10 turns can be
solved reliably or fast enough on a phone. Next: test coverage and latency
on a fresh set at ten turns, with fail-closed output preserved.
