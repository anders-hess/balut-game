# Exact Small Point bonus response by attainable sums

The opt-in `ORACLE_BONUS_ATTAINABLE_SUM` build groups totals by
what they can still earn toward the Small Point bonus. For every
remaining count of each category, a bitset contains each possible
sum from scoring those slots. Include zero in every category's set
so it represents an unplayed slot as well as a legal zero score.
The bitset uses independent per-slot sets; admitting extra sums
cannot cause an unsound merge.

For a fixed slot profile, mark every phase `t` from 1 to 499
where any attainable sum `s` makes `t+s` cross a bonus threshold.
Within any resulting interval, every `bonus(t+s)` is constant.
Store the lowest representative. Since zero and all partial
sums are present, this preserves both pre- and post-action
bonus, hence their difference. An actual score edge followed by
any child sum remains in the parent set. Periodic reduction by
50 above 450 differs only by an already-paid integer bonus;
that common offset cancels from future increments. Category
thresholds and already-paid root reward are kept separate.

Unlike the earlier common-divisor quotient, this also merges
phases separated by gaps in attainable scores even when all
scores have gcd 1. For example, with only Choice left, totals
295, 296, and 297 give the same bonus response: even its
minimum positive score of five crosses 300, and zero does not.

An independent set enumerator checked 330 slot-count profiles
with at most four turns left and 13,876,000 individual bonus
responses. Two independent JavaScript test groups also matched
170 routine and 278 targeted exact action values. The test only
changes research code; the app and default solver are unchanged.

## Paired diagnostic

On the same three archived 14-turn boards used by the earlier
lattice test, all 55 action numerators and denominators matched.
The baseline computed 6,066,508 states and the new build
5,990,051 (1.26% fewer). The simpler divisor method had used
6,007,233 states on the same fixtures, so the stronger grouping's
incremental state reduction is only 0.29%. The current paired
time totals were 216.6 s versus 212.0 s (2.2% less), too small a
sample to generalize to deployment.

Neither build solved any of the three 15-turn cases. With the
same 3M-state and 120 s per-root limits, the new build reached
the state cap three times; the reference reached it twice and
timed out once. This does not extend practical exact coverage.
The small gains do not justify promoting the option or spending
another pass on nearby bonus-phase equivalences. Next test a
frequent early/midgame decision that changes playing quality,
or a materially larger exact-search reduction.

```sh
bash research/oracle-v58/run_bonus_attainable_sum.sh
node research/oracle-v58/bonus-score-lattice.mjs --frozen bonus-attainable-sum-results
```
