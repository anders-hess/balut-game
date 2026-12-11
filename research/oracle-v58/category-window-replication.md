# Frozen three-turn scoring window: independent replication

Base 194fda35ecd30edb9dd9c0b6c0cc145314d1be19. Prelocked 128 fresh starts 4258821000–4258821127, eight consecutive shards of 16 with no outcome-dependent stopping. The full-window versus v1-prefix difference is primary. Compare ten-only versus v1-prefix and window versus ten-only on the same paired seeds. Initial v1 positive/scratch groups and the worst window loss are descriptive.

The pilot decision code and exact solver are shared. Each game starts at the same v1 stop with ten turns left. All arms use the same indexed physical dice, and v1 controls holding and stopping on each arm's own evolving card. The baseline retains v1 scoring; ten-only enables exact-first scoring once; the window enables it at ten, nine and eight remaining. Evaluate every legal aftercard at the appropriate before-roll horizon, 250,000 states and 180 seconds per card, reusing identical scorecards. A resource limit yields bounds. Keep v1 on ties or without a strictly better certified winner. At seven remaining, require an exact integer expected total final BP value for every arm; an unresolved endpoint aborts the shard. Cold integer equality is checked on the first seed of every shard. All-start paired t intervals describe variation in the prefixes and in the realized dice during the window, conditional on this fixed policy; the tail has no rollout noise.

Reproduce from the repository root (GNU C++20, Node, Python/SciPy):

```sh
bash research/oracle-v58/run_category_window_replication.sh /tmp/balut-window-rep-checkpoints > /tmp/replication.jsonl
cmp /tmp/replication.jsonl research/oracle-v58/category-window-replication-results.jsonl
python3 research/oracle-v58/exact-category-window-summary.py /tmp/replication.jsonl replication
```

Use a new checkpoint directory for an independent run. A completed shard is renamed atomically and validated on reuse; unfinished shards are recomputed. Do not treat a subset of shards as confirmation. This compares scoring policies before a common optimal seven-turn endpoint. A separate end-to-end test against deployed v1 is needed for any broader claim.

## Complete results

All 128 paired starts, all eight shards and all 384 arm endpoints were present. The 384 window choices had exact values for every legal category, with no fallback. The ten-only arm shares the initial scoring computation with the window arm. Overrides by turn: 23 at ten, 17 at nine, 32 at eight. Seventy games had zero overrides, 45 had one, 12 had two and one had three.

| Comparison | Mean BP per start | Nominal paired 95% interval | Better / worse / equal | Worst / best BP |
|---|---:|---:|---:|---:|
| Full window minus v1-prefix | +0.04144 | [+0.00542,+0.07747] | 47 / 8 / 73 | −0.91190 / +1.19881 |
| Ten only minus v1-prefix | +0.01050 | [−0.00420,+0.02519] | 15 / 4 / 109 | −0.41149 / +0.47050 |
| Full window minus ten only | +0.03095 | [−0.00133,+0.06323] | 41 / 4 / 83 | −0.91190 / +1.19881 |

The fresh primary interval excludes zero, reproducing the pilot's direction with a smaller point estimate (pilot +0.07613). Neither secondary interval excludes zero. Initial v1 positive scoring (87 games) averaged +0.04908 BP for the window vs baseline; initial scratches (41 games) averaged +0.02525. These descriptive groups were not used to change the policy.

Worst window loss: seed 4258821015. The window agreed on Sixes at ten, changed Sixes to Choice at nine (+0.04261 BP assuming optimal play thereafter), and agreed with the v1 Straight choice on its resulting card at eight. After the realized eight-turn dice and hybrid play, its seven-turn value was 8.00937 vs 8.92127 for both comparison arms. Thus the only override in that game increased the nine-turn conditional value while the realized prefix led to a lower exact endpoint. The best window result was seed 4258821119; the worst ten-only loss was seed 4258821037.

Cold integer comparisons passed for each solved card in the first seed of all eight shards. A separate run reproduced the replication line for 4258821112, and the same runner in pilot mode reproduced the archived first pilot game byte for byte. The four-shard checkpoint can be recovered from commit b3e312ea2a16d73aeccd222eb7bd3c91ce9a45d4.

Next independent benchmark: lock new seeds and compare a complete candidate (frozen opening and midgame category policies, this late scoring window, and optimal final seven turns) against deployed v1 from the initial roll through final scoring. Use paired physical innovations for all 28 turns, report realized final BP including the bonus, all-start gain and loss distribution, and predefine sample size from paired variance or a separate budget pilot. A third v1-prefix plus exact-seven arm can quantify how much improvement comes from the tail.
