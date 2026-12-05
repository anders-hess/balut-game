import assert from 'node:assert/strict';
import { evaluate } from './action-bellman.mjs';
import { nativeProbe } from './native-tail-probe.mjs';

const [old, compact] = process.argv.slice(2);
assert(old && compact);
const solved = (binary, root, cap = 100000) =>
  nativeProbe(binary, root, cap, 12000, { maxTurns: 10 });
const base = {
  fours: [20, 16, 16, null],
  fives: [0, 0, 0, 0],
  sixes: [0, 0, 0, 0],
  straight: [0, 0, 0, 0],
  fullHouse: [0, 0, 0, null],
  choice: [5, 5, 5, 5],
  balut: [0, 0, 0, null],
};
const unreachable = { ...base, fours: [0, 0, 0, null], choice: [18, 18, 18, 18] };
const crosses = { ...base, fours: [16, 16, 16, null] };
const lastStraight = { ...base, straight: [15, 15, 15, null] };
const perfectClosed = { ...base, straight: [15, 15, 15, 15] };
const fallenClosed = { ...base, straight: [15, 15, 15, 0], choice: [5, 5, 5, 20] };
let count = 0;
for (const scorecard of [base, unreachable, crosses, lastStraight, perfectClosed, fallenClosed]) {
  const currentDice = scorecard === lastStraight ? [1, 2, 3, 4, 5] : [4, 4, 4, 4, 4];
  for (const rollsRemaining of [0, 1, 2]) {
    const p = { scorecard, currentDice, rollsRemaining };
    const a = solved(old, p), b = solved(compact, p), independent = evaluate({ ...p, lookahead: 4 });
    assert.equal(a.status, 'SOLVED_INTEGER');
    assert.equal(b.status, a.status);
    assert(b.states <= a.states);
    assert.equal(independent.status, 'EXACT');
    assert.equal(b.denominator, a.denominator);
    assert.equal(b.denominator, independent.denominator);
    assert.deepEqual(b.actions, a.actions);
    assert.deepEqual(b.actions, Object.fromEntries(independent.actions.map((x) => [x.id, x.lower])));
    count += Object.keys(a.actions).length;
  }
}
for (const [paid, dead, bp] of [[base, unreachable, 2n], [perfectClosed, fallenClosed, 4n]]) {
  const p = { currentDice: [4, 4, 4, 4, 4], rollsRemaining: 2 };
  const earned = solved(compact, { ...p, scorecard: paid });
  const missed = solved(compact, { ...p, scorecard: dead });
  assert.equal(earned.denominator, missed.denominator);
  assert.equal(earned.states, missed.states);
  for (const [id, q] of Object.entries(earned.actions)) {
    assert.equal(q - missed.actions[id], bp * earned.denominator);
  }
}
assert.deepEqual(solved(compact, { scorecard: base, currentDice: [4, 4, 4, 4, 4],
  rollsRemaining: 2 }, 1), { status: 'STATE_LIMIT' });
console.log('PASS:', count, 'exact action numerators vs original and independent JS, paid offsets, crossing edges, state cap');
