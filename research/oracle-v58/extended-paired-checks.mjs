import assert from 'node:assert/strict';
import { compareExtension, realizedDecomposition, sparseExtension } from './extended-paired-benchmark.mjs';
import { makeDeepSolver } from './deep-paired-benchmark.mjs';

const [native] = process.argv.slice(2);
assert(native);
const wasCalled = ({ turnsRemaining, rollsRemaining }) => [turnsRemaining, rollsRemaining];
const policy = sparseExtension(wasCalled, wasCalled);
assert.deepEqual(policy({ turnsRemaining: 7, rollsRemaining: 1 }), [7, 1]);
assert.deepEqual(policy({ turnsRemaining: 10, rollsRemaining: 2 }), [10, 2]);
assert.deepEqual(policy({ turnsRemaining: 8, rollsRemaining: 0 }), { status: 'SKIPPED' });
assert.throws(() => policy({ turnsRemaining: 11, rollsRemaining: 2 }));

// Each outcome in the extra turns exercises the actual game's fallback path.
// Common tail is solved by the genuine seven-turn solver, not a mock.
const called = [];
const common = makeDeepSolver(native, 100000, 12000);
const result = compareExtension(1, 588000, common, ({ turnsRemaining, rollsRemaining }) => {
  called.push([turnsRemaining, rollsRemaining]);
  return { status: turnsRemaining === 9 ? 'TIMEOUT' : 'STATE_LIMIT' };
});
assert.deepEqual(called, [[10, 2], [9, 2], [8, 2]]);
const [pair] = result.pairs;
assert.deepEqual(pair.divergencesFromV1Trace, []);
assert.deepEqual(pair.extraRoutes, { 8: 'STATE_LIMIT', 9: 'TIMEOUT', 10: 'STATE_LIMIT' });
assert.equal(pair.tail7, pair.sparse10);
assert.equal(result.comparisons.sparse10_vs_tail7.ties, 1);
assert.deepEqual(result.deepRoutes.tail7, Object.fromEntries(Object.entries(result.deepRoutes.sparse10)
  .filter(([key]) => /^[567]:/.test(key))));
assert.deepEqual(pair.realizedBigPoints.sparse10, pair.realizedBigPoints.tail7);
for (const arm of ['v1','tail7','sparse10']) {
  assert.equal(Object.values(pair.realizedBigPoints[arm]).reduce((a,b)=>a+b,0), pair[arm]);
  for (const phase of ['early','middle']) {
    for (const field of ['decisions','scored','scratches','rerolls']) {
      assert.equal(result.phaseMetrics[arm][phase][field], result.phaseMetrics.v1[phase][field]);
    }
  }
}
assert.deepEqual(realizedDecomposition({ totalBig: -2, categoryBigPoints: { fours: 0 }, bonus: -2 }),
  { fours: 0, bonus: -2 });
assert.throws(() => realizedDecomposition({ totalBig: 1, categoryBigPoints: { fours: 0 }, bonus: 0 }));
console.log('PASS: first-roll-only extension, explicit state-limit/timeout fallback, shared final-seven parity');
