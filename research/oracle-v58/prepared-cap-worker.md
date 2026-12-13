# Background worker for exact player advice (Node research only)

Move native scorecard preparation off the caller's event loop. Keep only the newest board waiting for the worker and at most one advice message in flight. Work on an older board can finish under its own timeout, but its result cannot update the new board. A newer roll invalidates any older outstanding answer. Graceful close lets active native work drain without starting queued jobs.

At a player decision, if the worker has not prepared the current card, return V1 without exact numbers. If an exact read misses the response deadline, return the same safe fallback. The deadline bounds when the controller allows an exact worker result; it is not a bound on V1's own computation or rendering latency. Errors and a capped computation also fail closed. Use a fixed 400k state limit for nine turns and fewer and 250k at ten; this is a research choice, not a deployment default.

Run `bash run_prepared_cap_worker.sh`. The real worker test verifies that the caller processes timer ticks during preparation, and checks every legal integer value against a cold native calculation in three roll stages on an actual nine-turn card. Synthetic transport tests exercise stale boards, deadline races, worker failure, cap behavior and orderly close. The real capped test uses a deliberately tiny budget. No browser build, mobile latency, memory budget or live app behavior is established by this prototype.

Verified: all nine checks passed, including real native parity and capped fallback.
