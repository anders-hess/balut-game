# Independent 8–11-turn score bridge replication

The frozen earlier model was repeated on 4,096 new paired games (seeds
925901000–925905095). No threshold, ranking, or category rule was adjusted
after looking at outcomes. Only positive scoring assignments at the designated
late-midgame windows can change; stop and hold actions are unchanged within a
given scorecard. All arms use the same seven-turn exact-value tail. Shared and
cold mode agreed for 32 audited endpoints; 8,116 canonical endpoints were used.

| Applied score windows | Mean Big Points/game vs. joint | Approx. paired 95% interval | Affected games |
|---|---:|---:|---:|
| 10–11 turns remaining | +0.00933 | [0.00277, 0.01590] | 461 / 4096 |
| 8–9 turns remaining | +0.01258 | [0.00822, 0.01694] | 446 / 4096 |
| Both | +0.01977 | [0.01190, 0.02763] | 829 / 4096 |

The combined branch made 939 bridge scoring changes and beat the joint branch
on 563 paired games, lost on 262, and tied on 3,271. Worst paired exact-tail
difference was −2.85722 BP: seed 925904430 chose Choice 24 over Sixes 12 with
nine turns left, then Choice 25 over Sixes 12 with eight left. This is a
realized prefix difference plus exact expected tail, not a proof of local
regret at those early states. It warrants a separate conditional audit, not a
new Choice-25 stopping rule. The other largest drops were −2.77147 and
−2.63604 BP.

Combined was +0.26425 [0.22102, 0.30748] against v1 with the same exact tail,
of which +0.01977 was the bridge increment. The bridge's prior independent
batch was +0.01568 on 4,096 games. Equal-weight pooled point estimate:
+0.01772 BP/game across 8,192 games. These results replicate late-midgame
score-field selection only; they say nothing new about opening hold/stop
quality, browser performance, or global optimality. No app or PR #3 changes.

Reproduce with the exact batch helper specified in local-score-bridge.md:
node research/oracle-v58/local-score-bridge-replication.mjs /path/to/helper
