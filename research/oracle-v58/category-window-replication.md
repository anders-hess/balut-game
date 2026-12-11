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
