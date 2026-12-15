# Opening Full House: bank, reroll one die, or reroll both pair dice?

With a triple plus pair and one roll left, compare banking Full House, releasing one die from the pair, and releasing the entire pair. From new opening prefixes, choose two positions each where the frozen policy banks or rerolls the pair. For each of 48 new future-roll streams, integrate the one-die and two-dice outcomes with exact weights (1/6 and 1/36), then use the same frozen scoring policy and exact optimal final seven turns. In the one-die plan, one face keeps Full House and one yields four of a kind; it cannot reach five of a kind. Confidence estimates treat future-roll streams, not enumerated dice outcomes, as independent.

| Seed | Incumbent | One minus bank | Two minus bank | One minus two |
| --- | --- | ---: | ---: | ---: |
| 931301000 | Bank | −0.329 | −0.209 | −0.120 |
| 931301002 | Bank | −0.890 | −0.751 | −0.139 |
| 931301039 | Two | +0.131 | +0.245 | −0.114 |
| 931301043 | Two | −0.605 | −0.521 | −0.084 |

All four comparisons of one versus two had upper bounds below zero at mean + 2.5 standard errors. At the two bank incumbents, one did not beat bank. So there is no one-die candidate here despite its apparently safer floor. The last row is a new candidate for **banking** (three fives and two sixes at t25), but the nominal advantage of +0.521 BP versus incumbent two-dice reroll has conservative 2.5-SE lower bound −0.101. This was an exploratory screen; use independent futures and comparable other boards before considering a rule. No whole-game or per-facet improvement has been established. Any Choice25 entries are actions taken by the frozen model, not an adopted new override.

44 prefixes, four distinct roots; 1,465 exact endpoints, 22 cold checks and 168 forced rollout/post-roll checks. No change to policy.

Run `node research/oracle-v58/local-opening-full-house-one-die.mjs /path/to/exact-boundary-batch` with the exact-seven integer build.
