# How much can a different last-roll action gain in early play?

Fixed pilot from 1c2300632677ef8017c5f01e127b328340944493. Twelve consecutive independent starts beginning at 944601000. Six opening turns (27 through 22 remaining), six spread through midgame (21,20,18,16,14,12 remaining). At the assigned turn take the natural one-roll-left position under frozen v2. Preserve early stops as zero for the policy contrast. Sampling uses neither model disagreement, hand type nor observed outcome.

Enumerate one stop and every legal distinct held multiset of size 0–4. Stop uses the incumbent score when it would stop, otherwise its forced scorer. Integrate physical ordered current draws exactly with common denominator 7776; aggregate equal scored successors. Use frozen v2 for later holds, stops and fields. For each paired future stream compute optimal expected total BP from the reached seven-turn cards using the integer solver; verify denominator and cold parity. The intervening prefix of each continuation is sampled.

Eight discovery continuations per card (944701000+128i) rank all actions. Lock the highest alternative excluding the incumbent, breaking numerical ties by original order. Propose only if discovery gain is positive. Independently price that same alternative even if rejected on 24 fresh continuations (944801000+128i). Primary policy contrast includes abstentions and early stops. Descriptive opportunity frequency uses control mean >0.05 BP; stronger criterion uses its nominal 95% lower bound >0.05. These count only the nominated alternatives. No tuning, repeated selection on confirmation, or search for a favorable subset.

Run from this directory:

~~~sh
bash run_early_mid_headroom.sh > /tmp/headroom.json
cmp /tmp/headroom.json early-mid-headroom-results.json
python3 early-mid-headroom-report.py
~~~

Control differences estimate one forced decision under common continuation. Phase intervals use independent start means and t(5); card intervals use paired stream differences and t(23). The small fixed phase sample and unadjusted intervals make these descriptive. Discovery can miss a useful alternative or nominate a losing one. This experiment cannot bound optimal early play or establish whole-game benefit.

## Independent confirmation

| Phase | Eligible / starts | Actions | Proposed | Mean BP/start [nominal paired 95%] | Worst proposed |
|---|---:|---:|---:|---|---:|
| Opening | 6/6 | 108 | 2 | −0.0272 [−0.0915,+0.0371] | −0.1520 |
| Midgame | 5/6 | 98 | 1 | −0.0368 [−0.1315,+0.0578] | −0.2210 |

All three discovery-positive choices had negative control estimates. Across **all** locked alternatives (also those rejected), control means exceeded +0.05 BP on 0/6 opening and 0/5 midgame roots. One rejected midgame choice had a small positive point estimate (+0.0189); its interval crossed zero. Worst alternative was rerolling from the incumbent 20-point Straight on prefix 944601007 (−1.147 BP, interval [−1.674,−0.621]); discovery correctly preferred stopping. Worst proposed switch, prefix 944601010, gave up a pair of fives from two pairs. The earlier restricted model agreed with the incumbent on all six positions where it applied. Use node headroom-agreement-check.mjs to verify model agreement and slate sizes. Eleven panels used 88 discovery and 264 confirmation streams; runtime including compilation was 11m58s.

These data do not identify a confirmed positive contrast for training. A future label collection could budget more discovery streams per independent root, validate nominations on fresh streams, and reserve further untouched boards and outcomes for any learned policy. No adoption.
