# Shared premium hands

At the same 32 frozen-policy stops, retain the feasible schedule lower bound and the joint Straight/Full House upper bound. Replace just the structural ceiling for Balut, Choice, and total-small bonus.

A premium hand is a Balut or has sum at least 25. Before any turn, even conditional on previous play, its probability under any legal policy is at most p = 196795414656 / 7776³, computed by the exact two-reroll Bellman recursion for this indicator. The count over n turns is stochastically dominated by Binomial(n,p): couple each conditional indicator with a fresh uniform and compare its conditional success threshold to p. No independence of actual policy decisions is required.

Given k premium opportunities, assign up to k to successful Balut placements (at most 50 small points each); only unused opportunities can lift a Choice slot from its ordinary ceiling 24 to 30. Limit each allocation by actual vacancies. Failed Balut placements earn zero. Other placements consume the remaining turns and may add their field maximum to total-small. Maximize the joint Balut points, Choice threshold points and monotone total bonus over the split, then average this nondecreasing ceiling with integer binomial weights. This grants hindsight and free maxima in other fields, so covers every attainable continuation. The compressed state needs vacancy counts, booked Balut points, Choice subtotal, other attainable raw points and remaining turns. The threshold defines an event for counting, never a policy decision.

|Turns left|Strictly tightened actions|Mean reduction BP|Mean remaining width BP|Eliminated actions|Certified stops|
|---|---:|---:|---:|---:|---:|
|24|112/112|0.05428|27.64434|0|0/16|
|16|102/102|0.17396|18.83030|0|0/16|

Every previous upper numerator and lower numerator matched the archived natural cohort. All 512 archived exact-seven successor values remained enclosed. Replay: from this directory run `node premium-certificate.mjs > /tmp/bounds.json` and `gzip -dc premium-certificate-results.json.gz | cmp - /tmp/bounds.json`. Fresh process replay matched. No whole-game evaluation. The union counts high sums as potential Baluts, which inflates Balut supply. Next test: intersect this bound with a separate exact binomial cap using the smaller Balut-only event, and count strict eliminations on these same stops.
