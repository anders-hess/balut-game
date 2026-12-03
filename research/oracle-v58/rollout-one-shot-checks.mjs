import assert from 'node:assert/strict';
import { evaluate } from './action-bellman.mjs';
import { fairRollStream, play } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';
import { baselineOnStream, screenOne } from './rollout-one-shot.mjs';

const stream = fairRollStream(589499);
const reference = play(stream, 'v1');
const v1 = baselineOnStream(stream);
assert.equal(v1.score, reference.totalBig);
assert.deepEqual(v1.ids, reference.trace.flat().map(({ id }) => id));
const roots = v1.checkpoints.middle;
assert.deepEqual(roots.map(({ position }) => position.turnsRemaining), [16, 12]);

let calls = [];
const guesses = (position, trials, seed) => {
  const idx = roots.findIndex((r) => r.position === position);
  calls.push({ idx, seed });
  const rootId = actionId(roots[idx].action);
  const legal = evaluate({ ...position, lookahead: 1 }).actions;
  const baseline = legal.find(({ id }) => id === rootId);
  const challenger = legal.find(({ id }) => id !== rootId);
  assert(baseline && challenger);
  return { baseline, challenger, paired: { n: trials, pairs: Array(trials).fill({ delta: 0 }) }, ms: 1 };
};
let result = screenOne(roots, stream, v1.score, 4, 1500000000, (p, n, s) => {
  const out = guesses(p, n, s);
  return { ...out, status: 'KEEP_V1', chosen: out.baseline };
});
assert.equal(result.realized, v1.score);
assert.equal(result.tried, true);
assert.equal(calls.length, 1, 'rejection does not permit a second screen');
calls = [];
let chosen;
result = screenOne(roots, stream, v1.score, 4, 1500000000, (p, n, s) => {
  const out = guesses(p, n, s);
  if (calls.length === 1) return { ...out, status: 'NO_CHALLENGER', challenger: null };
  chosen = out.challenger;
  return { ...out, status: 'ESTIMATED_OVERRIDE', chosen };
});
assert.equal(result.realized, suffixScore(roots[1].position, chosen, stream));
assert.equal(result.status, 'ESTIMATED_OVERRIDE');
assert.deepEqual(calls, [{ idx: 0, seed: 1500000000 }, { idx: 1, seed: 1500000512 }]);
calls = [];
result = screenOne(roots, stream, v1.score, 4, 1500000000, (p, n, s) =>
  ({ ...guesses(p, n, s), status: 'NO_CHALLENGER', challenger: null }));
assert.equal(result.realized, v1.score);
assert.equal(result.tried, false);
assert.equal(calls.length, 2);
console.log('PASS: full guide parity, independent draw blocks, and exactly one attempted override per phase');
