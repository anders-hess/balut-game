# Learning action values from the exact seven-turn teacher

Design fixed before labels: 32 training boards (v1 prefixes 943701000–031) and 32 held-out boards (943702000–031). At eight turns remaining, start a fresh natural turn on each board, using the physical stream at index 20 from 943801000+i for training and 943901000+i for control. Follow v1 to the observed decisions with one or zero rerolls remaining. Early stops can remove later observations; retain every board. Assert disjoint boards even after sorting slots within each category. All compatible aftercards are labeled on every board, regardless of the observed hand.

Enumerate all 252 final hands as multisets, score every open field including zeros, and deduplicate identical category/raw-score successors within each board. Compute exact pre-roll final BP numerators for these successors from the archived seven-turn integer solver. Reverse the order and recompute cold on the first training and test boards. All stop actions and proper submultiset holds, including rerolling all dice, compete. Weight each draw multiset by its ordered multiplicity. The teacher chooses the maximum exact category value after each roll; every action numerator uses denominator 7776^22. The report independently reconstructs all actions of the first reached one-roll test decision by ordered enumeration.

Fit one board-centered linear ridge regression of exact successor BP differences using the existing afterstate-score-model features, ridge 0.08, equal total weight per training board and equal weight per distinct successor. Centering is equivalent to fitting within-board contrasts. No margin, extra feature, hyperparameter search or use of test labels in training. The learned policy ranks stop categories by predicted value and holds by the exact expectation of the best predicted category. Exact predicted ties use existing category/subset order. All exact ties count as correct.

First-action regret gives each first action optimal scoring following a reroll. Policy regret instead follows each evaluated policy's own scoring on the final hand, followed by the same optimal seven-turn tail. Baselines are v1 and archived frozen v2. Pairwise ranking and BP difference error use unequal exact action pairs and give each root equal weight. Zero- and one-roll results are separate since both observations may come from one board. Conditional values are exact; sampling uncertainty across boards remains.

~~~sh
set -o pipefail
bash run_eight_teacher.sh | gzip -n > /tmp/eight-teacher-results.json.gz
cmp /tmp/eight-teacher-results.json.gz eight-teacher-results.json.gz
python3 eight-teacher-report.py
~~~

## Held-out results

32 training boards supplied 1,447 distinct within-board successor labels across 21 open-category masks. All 32 disjoint test boards supplied 1,410 labels across 19 masks. They reached 32 one-roll decisions and 28 zero-roll decisions. No solver fallback. Independent physical-draw enumeration matched all 18 action numerators on control prefix 943702000.

| Rerolls | Exact first choices (v1 / v2 / learned) | Mean first-action regret (v1 / v2 / learned), BP | Mean regret including own scoring (v1 / v2 / learned), BP |
|---|---|---|---|
| 0 | 24 / 27 / 16 of 28 | .03726 / .00125 / .05906 | .03726 / .00125 / .05906 |
| 1 | 21 / 21 / 19 of 32 | .02468 / .02468 / .03784 | .05793 / .04870 / .07881 |

With zero rolls, within-board pairwise concordance was 77.0% and mean absolute pairwise BP error 0.606. The model changed 13 v2 choices, improved one and worsened 12 (against v1: one improved, nine worsened). Worst first-choice difference versus v2 was −0.351 BP on prefix 943702021. With one roll the corresponding ranking accuracy was 87.2% and error 0.224 BP; one of seven changes improved the first choice and six worsened it against each baseline. Worst first-action difference was −0.186 BP on prefix 943702007. Including own scoring, model minus v2 was −0.0578 BP [−0.0938,−0.0218] at zero rolls and −0.0301 [−0.0632,+0.0030] at one (nominal board-level intervals). Most unequal pairs can be ordered correctly while the model still misorders the handful of competitive actions that determine play.

Park the fit. For an independent transfer diagnostic, freeze these exact weights; draw 64 fresh prefixes per phase at 24 and 16 turns remaining; choose the first one-roll decision per game, retain all no-ops, and compare the locked model and v2 first actions on 48 independent paired continuations per disagreement with exact current roll probabilities, common frozen scoring and exact7. Pre-register mean BP over all starts by phase and require a positive lower bound before scheduling a separate whole-game trial. This tests transfer directly without reusing these boards.
