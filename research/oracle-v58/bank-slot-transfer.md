# Banking a threshold or spending a last slot at the last reroll

Scan 512 consecutive frozen prefixes from 941501000. At the reached last reroll consider opening (22–27 turns left) and midgame (12–21). Eligibility requires V1 to reroll exactly one die and the established forced-stop scorer to select a positive category whose category-specific V1 BPIV is within 0.30 BPIV of V1's reroll. The threshold is a pre-measurement closeness filter. Record all reached, one-die, positive and eligible decisions.

The marked group banks an immediate increase in total Big Points (category award or total-score bonus) or consumes the last open slot of the chosen field. Ordinary controls satisfy neither condition. Within each phase freeze three marked roots, prioritizing diversity in field and dice multiplicities, then deterministic hash. Match each to the available ordinary root minimizing two times field mismatch plus multiplicity mismatch plus absolute BPIV-gap difference. Require distinct prefix seeds. The primary contrast is stop minus V1 reroll, averaged over the six fixed roots per phase. The secondary contrast is the marked mean minus the ordinary mean. Group membership also reflects earlier play, so this comparison is descriptive.

Use 12 paired screening suffixes and 32 independent paired control suffixes per root (bases 941601000 and 941701000, stride 128). The screen never changes the panel or the actions. For the current reroll sum all six ordered physical replacements with integer weights and frozen terminal scoring. A stop is deterministic. Share subsequent dice within each pair and use the parent frozen V2 continuation with V1 timing/holds. The solver integrates the final seven turns optimally and checks a cold numerator in each panel. The intervening turns use Monte Carlo. Intervals use independent root-level Monte Carlo variances and Welch t degrees of freedom conditional on the fixed panel; they exclude uncertainty from sampling new boards.

Reproduce in this directory with `bash run_bank_slot_transfer.sh > /tmp/bank.json` and `python3 bank-slot-transfer-report.py /tmp/bank.json` (SciPy).

| Fixed control contrast, BP per decision | Opening (95%) | Midgame (95%) |
|---|---:|---:|
| All six roots | −0.278 [−0.341, −0.215] | −0.142 [−0.189, −0.095] |
| Marked | −0.247 [−0.327, −0.166] | −0.178 [−0.244, −0.112] |
| Ordinary | −0.309 [−0.408, −0.210] | −0.107 [−0.174, −0.039] |
| Marked minus ordinary | +0.062 [−0.064, +0.189] | −0.071 [−0.165, +0.023] |

Opening: 2,893 reached decisions, 1,023 one-die rerolls, 778 positive stops, 442 close (14 marked). Midgame: 4,855 reached, 1,680 one-die, 1,236 positive, 589 close (153 marked). All six matches shared the same score field and multiplicity pattern. All six marked roots spent the last slot; four also banked two immediate Big Points. This panel cannot isolate a pure threshold effect. Four-of-a-kind dominated opening; the panel also covers two-pair and single-pair hands. Eleven of twelve control estimates favored rerolling. The worst mean was −0.400 BP for banking Sixes 24 in the last slot at seed 941501007. Ordinary Choice 26 produced only +0.013 BP on its new midgame card. There is no evidence here for a transferable stop override.
