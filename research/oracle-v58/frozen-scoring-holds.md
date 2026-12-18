# Eight turns remaining, frozen field scoring

Predeclared design. Sample 32 fit, 16 validation and 64 fresh control prefix boards at eight turns remaining. Prefix blocks start at 944301000 (fit/validation) and 944302000 (control); independent current-turn streams start at 944401000 and 944501000. Simulate v1 to one roll left. Retain early stops as zero intention-to-test gains. Assert board uniqueness across all splits. The primary metric is the paired change in expected final BP per control start. Require mean gain above +0.01 BP and a positive nominal 95% lower bound for a transfer check. No policy adoption.

Freeze the archived v2 field selection for the 252 possible known hands. The single stop alternative uses incumbent scoring (the actual category when the incumbent stops; otherwise the forced final scorer). Enumerate every legal distinct held submultiset including reroll-all and integrate frozen scores over the exact multinomial outcomes. Only the final seven turns have optimal unrestricted continuation. Conditional action values share denominator 7776^22. Cold reversed successor parity is checked on the first eligible index-zero board of each split if reached. The v1 comparison uses its own stop/hold with identical frozen field scoring.

Start with expected BPIV of the fixed scoring category. Fit ridge 0.08 on differences of existing expected aftercard features vs incumbent, targeting exact BP contrast minus BPIV contrast. All actions enter; per-board normalized weights 1/(0.25+absolute exact contrast) emphasize competitors. Choose the abstention margin among abstain, .5, .2 and .05 BP by the **actual sum of exact gains of selected actions** on validation only, breaking ties toward abstaining. Preserve the winner unchanged. Secondary shadow diagnostic always uses .05. Never choose a field using model predictions. The exact best action with this scorer quantifies the achievable ceiling on these same cards.

Reproduce from this directory:

~~~sh
set -o pipefail
bash run_frozen_scoring_holds.sh | gzip -n > /tmp/holds.gz
cmp /tmp/holds.gz frozen-scoring-holds-results.json.gz
python3 frozen-scoring-holds-report.py
~~~

## Results

The 16-board validation chose .05 (+0.01240 BP/board; all more conservative choices yielded zero). The locked control had 64 starts, 63 reached one roll left and supplied 1,260 legal actions in total. One early stop stayed in the denominator. The challenger changed six decisions (four exact improvements, two exact losses) and averaged −0.00709 BP/start versus frozen v2, nominal paired 95% interval [−0.02996,+0.01578]. Across eligible positions only: −0.00720 BP. Best switch +0.10806; worst −0.71296 on prefix 944302059, abandoning the Full House stop to keep two fives. V1 with identical field scoring chose the identical first action on all eligible cards.

Exact teacher headroom was +0.00987 BP/start [0.00329,0.01645], +0.01003 per eligible decision. Thirteen of 63 eligible incumbents were strictly improvable. Largest possible improvement on a single card was +0.14727 BP. Challenger mean regret was 0.01696 BP/start versus incumbent regret 0.00987. The teacher ceiling and individual gains are exact conditional on these positions, frozen scoring and optimal seven-turn tail. The intervals describe board sampling, not numerical uncertainty. Park the correction; transfer was conditional on material independent improvement.
