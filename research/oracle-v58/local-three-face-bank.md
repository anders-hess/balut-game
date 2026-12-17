# Does an attainable score justify banking before the last roll?
17 December 2026. Research only. This is a timing comparison, not another low-pair hold variant.

Replay 4,096 fresh natural prefixes, seeds 936501000–936505095. Restrict to three distinct faces and one reroll with V1 holding four dice, 18–28 turns left. Test banking positive Fours, Fives, Sixes or Choice when that score either secures the bonus, covers the minimum needed to preserve mathematical attainability, or keeps the average requirement from rising. Exclude Choice 25. Choose six unique eligible boards in each phase by deterministic hash without reading outcomes, one board per prefix. Found 4,844 eligible opening positions (3,660 unique) and 1,855 early-midgame positions.

Against each score-now option, enumerate the actual six equiprobable results of the V1 hold in their original dice order, score afterward under frozen V2 scoring, and use that same continuation and the exact final seven turns on both arms. Per board, 32 independent suffix streams select an override only at estimated ≥+0.035 BP, and 64 fresh streams test it (936601000 +128 × board index). 5,343 exact boundary evaluations and 80 matching cold checks. Only the current die probabilities and final-seven solution are exact; earlier continuation averages are estimates.

* **Opening:** Eight alternatives on six boards. All eight scored worse on fresh suffixes. The only preliminary override, banking Choice 23 rather than rerolling the odd die in 6-3-3-6-5, went from +0.079 on selection to −0.561 BP on holdout [−0.913,−0.209].
* **Early middle:** Nine alternatives on six boards. None selected, all nine negative on holdout. Even banking Fives for two immediate Big Points on seed 936501170 was −0.284 expected final BP [−0.457,−0.110] versus rolling the odd die and applying frozen scoring.
* Across both phases, 16 of 17 nominal paired holdout intervals were wholly negative. These are limited board comparisons, not a phase-wide proof. An attainable or immediate category bonus alone did not justify stopping early here.

No new stopping rule, no app changes. Next test should change decision family or direction rather than relax the selection threshold after seeing the results.

Run `node research/oracle-v58/local-three-face-bank.mjs <exact-boundary-batch-binary>` using the previous exact integer configuration.
