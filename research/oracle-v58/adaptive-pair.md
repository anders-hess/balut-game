# Attainable two-turn allocation

After each legal scoring choice reserve one Choice slot and one slot in the first other open field in gameConstants order. If either is unavailable keep the dedicated schedule. On the next turn enumerate every hand, optimizing stop and both rerolls. At a stop assign the observed hand to whichever reserved field has the larger dedicated continuation expectation. Next turn play the other reserved field with its normal dedicated strategy; then resume the original schedule. This reordering is exact because dedicated turns use independent dice and fixed field strategies, and final BP depends on field scores, not their order. The first decision observes no future hand. The larger of the original and adaptive expected values is achievable by selecting that strategy on the known card. All Bellman maxima and chance weights are integers.

Run in this directory: `node premium-certificate.mjs --balut-count --adaptive-pair > /tmp/floor.json`. Compare using `gzip -dc adaptive-pair-results.json.gz | cmp - /tmp/floor.json`. Two processes reproduced identical bytes. The 512 archived exact successor values were enclosed. All natural upper numerators matched the parent fixture by seed and category.

|Turns|Raised floors|Mean increase BP/action|Mean remaining width|Strict eliminations|Certified stops|
|---|---:|---:|---:|---:|---:|
|24|112/112|0.105945|20.600470|0|0/16|
|16|96/102|0.165227|14.371584|0|0/16|

The feasible schedule improves but a single adaptive assignment leaves the subsequent long dedicated schedule intact. These are certificate widths on actual frozen stops, not playing-strength measurements. Change the proof objective next: bound the difference between two successor values directly. As a first test, seek a one-way simulation mapping between legal continuations on two aftercards under common rolls; prove that for every rival continuation a legal matching continuation yields at least its terminal BP on every path. Test strict dominance on archived exact pairs before applying it to these stops. Such a comparison could cancel common uncertainty without closing both absolute intervals.
