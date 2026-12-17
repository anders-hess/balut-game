# Does an explicit scorefield option value improve frozen scoring?

Compare the prior, the previous residual features, and a residual that adds three quantities per number category: probability of reaching 13 matching faces if each remaining slot receives one dedicated turn, marginal probability lost by removing one remaining slot, and that marginal value interacted with competition for turns from Choice, Straight, and Full House. A dedicated turn keeps every matching face and rerolls all others. Under that policy the count over n slots is binomial with 5n trials and success probability 91/216. That probability is mathematically exact for the restricted policy (computed in floating point), **not** the probability under the real game policy or an exact full-game value.

Both models use continuous paired BP differences, the same fixed prior and the same ridge penalty. When the frozen v2 scorer already differs from v1, all challenger arms preserve its choice; otherwise a challenger must exceed a 0.05 BP predicted margin. Train on the initial 72 card-pairs and the first sets of the eight reference and twelve weighting cards, excluding any repeated boards from the fresh sample by key. No fresh outcome tunes the model. Compare leave-one-card-out prediction and frozen decisions on ten preselected fresh natural scoring stops split by phase. Current dice are already known; the continuing path is simulated under the frozen policy until the exact final seven turns. All pairs share future dice.

Reproduce:

```sh
bash run_option_aftercard_control.sh >/tmp/option-control.json
node option-aftercard-fit.mjs /tmp/option-control.json
```

## Results

90 training boards remained after two board-key exclusions. Fresh RMSE was 0.384 BP for the fixed prior, 0.373 for the residual and 0.399 after adding the dedicated-turn option features. The extra features slightly improved RMSE in opening (0.453 to 0.448) but worsened it in midgame (0.270 to 0.344). Leave-one-board-out RMSE also rose from 0.352 to 0.381. On midgame seed 940901057 the option model estimated −0.752 BP for Full House over Sixes, compared with −0.103 in control.

Every challenger matched frozen v2 on all ten fresh boards. The one difference from v1 was the already established Sixes-to-Choice rule, +0.072 BP on that card; adding the feature changed no decisions in either phase. In leave-one-board-out the least favorable additional option switch lost 0.109 BP in its paired estimate. The sample is scoped to preselected pairs, not a population test. The fit reran byte-identically on the same saved control data. No adoption.
