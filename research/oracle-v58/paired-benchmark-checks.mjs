import { strict as assert } from 'node:assert';
import { applyReroll, fairRollStream, pairedBenchmark } from './paired-benchmark.mjs';

const stream = fairRollStream(580200);
assert.deepEqual(fairRollStream(580200), stream);
assert.notDeepEqual(fairRollStream(580201), stream);
assert.equal(stream.length, 28);
for (const turn of stream) {
  assert.equal(turn.length, 3);
  assert(turn.every((roll) => roll.length === 5 && roll.every((d) => d >= 1 && d <= 6)));
}
assert.deepEqual(applyReroll([5, 5, 2, 1, 5], [5, 1, 5], [6, 4, 3, 2, 1]), [5, 5, 3, 1, 1]);
assert.throws(() => applyReroll([1, 2, 3, 4, 5], [6], [1, 2, 3, 4, 5]));
assert.throws(() => applyReroll([1, 2, 3, 4, 5], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5]));
const run = pairedBenchmark(1, 580200);
assert.equal(run.wins + run.ties + run.losses, 1);
assert.deepEqual(
  ['early', 'middle', 'late'].map((phase) => run.metrics.exactTailHybrid[phase].scored),
  [9, 9, 10],
);
assert.equal(run.metrics.exactTailHybrid.early.exact, 0);
assert.equal(run.metrics.exactTailHybrid.middle.exact, 0);
assert(run.metrics.exactTailHybrid.late.exact >= 2);
assert.equal(run.deltaBigPoints.approx95, null);
const extended = pairedBenchmark(1, 581000, 4);
assert.equal(extended.tailTurns, 4);
assert.equal(extended.metrics.exactTailHybrid.late.v1Fallback +
  extended.metrics.exactTailHybrid.late.exact, extended.metrics.exactTailHybrid.late.decisions);
assert.equal(Object.values(extended.exactComparisons).reduce((a, r) => a + r.decisions, 0),
  extended.metrics.exactTailHybrid.late.exact);
assert.equal(Object.values(extended.exactComparisons).reduce((a, r) => a + r.overrides, 0),
  extended.metrics.exactTailHybrid.late.strictOverrides);
for (const n of [1, 2, 3, 4]) {
  assert(Object.keys(extended.exactComparisons).some((k) => k.startsWith(n + ':')));
}
assert.throws(() => pairedBenchmark(1, 581000, 5));
console.log('PASS: shared dice, reroll validity, complete 28-turn paired play and phase accounting');
