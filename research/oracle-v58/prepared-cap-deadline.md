# Can the capped exact endgame be prepared before the throw?

Use the two nine-turn cards from the sole capped seed in the 512-game combined test, plus twelve new V1 streams observed at nine and ten turns left. Prepare every legal scoring successor and reconstruct all roll stages before seeing actual dice. Compare 250k states, retry after a cap at nine up to 400k, and use 400k immediately at nine. Ten-turn budget remains 250k in all three policies.

This is an offline deadline replay. A job that is pending, capped or stale never carries over numeric impact or an exact label. It returns V1 without waiting at the simulated decision instant. Installing a larger budget in the real app was not tested. Replay deadlines of 0, 1, 3, 5, 7.5, 10 and 15 seconds after starting. At selected cards, independently compute all legal actions for one roll at each of the three stages and demand exact integer parity. Compare the observed head start needed, not CPU throughput alone.

Reproduce with `bash run_prepared_cap_deadline.sh prepared-cap-deadline`. No app changes.

## Observations

| Cohort / simulated head start | Exact reports | Strict improvements available |
|---|---:|---:|
| 12 fresh, nine turns, 250k, 3 seconds | 10 | 3 |
| 12 fresh, nine turns, 250k, 5 seconds | 12 | 3 |
| 12 fresh, ten turns, 250k, 5 seconds | 8 | 3 |
| 12 fresh, ten turns, 250k, 7.5 seconds | 11 | 3 |
| Two known hard nine-turn cards, 400k upfront, 10 seconds | 2 | 2 |
| Same hard cards, begin at 250k and retry at 400k, 10 seconds | 0 | 0 |

The two hard cards required 297,121 and 349,409 states. Starting at 400k prepared them in 8.0 and 8.6 seconds offline; restarting after the lower cap took 15.0 and 14.9 seconds. Both better actions are exact, worth about +0.047 and +0.019 expected BP versus V1's first action under common optimal continuation. This paired timing example does not establish a general latency or memory budget. At zero head start, no prepared result was available. All 412 audited action numerators matched colder recomputation; three existing prepared-route tests also passed.

The defensible design currently keeps V1 available when exact advice misses the deadline. The hard-case recovery is more practical as a bounded preparation job than a synchronous retry, but needs real-device measurement and a clearly versioned, isolated preview before rollout.
