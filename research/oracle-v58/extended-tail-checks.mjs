import assert from 'node:assert/strict';
import { nativeProbe } from './native-tail-probe.mjs';

const [extended, legacy, reference] = process.argv.slice(2);
assert(extended && legacy && reference);
const config = { maxTurns: 10 };
const cap = 100000;
const timeout = 25000;
// Nine non-Balut entries cannot trigger any award or bonus. In the first
// fixture, the remaining Choice cannot either: exact terminal BP is -2.
const constant = {
  fours: [0, 0, 0, null], fives: [0, 0, 0, null], sixes: [0, 0, 0, null],
  straight: [0, null, null, null], fullHouse: [0, null, null, null],
  choice: [5, 5, 5, null], balut: [0, 0, 0, 0],
};
const possibleBalut = { ...constant, choice: [5, 5, 5, 5], balut: [0, 0, 0, null] };
const root = { scorecard: constant, currentDice: [6, 6, 6, 6, 6], rollsRemaining: 2 };
const flat = nativeProbe(extended, root, cap, timeout, config);
assert.equal(flat.status, 'SOLVED_INTEGER');
assert.equal(flat.denominator, 7776n ** 29n);
assert(flat.denominator.toString(2).length > 320);
assert(Object.values(flat.actions).every((q) => q === -2n * flat.denominator));
assert.throws(() => nativeProbe(extended, root, cap, timeout), /turn budget/);
assert.throws(() => nativeProbe(legacy, root, cap, timeout, config), /1 to 7 turns/);
assert.deepEqual(nativeProbe(extended, root, 1, timeout, config), { status: 'STATE_LIMIT' });

const varRoot = { ...root, scorecard: possibleBalut };
const changed = nativeProbe(extended, varRoot, cap, timeout, config);
const approx = nativeProbe(reference, varRoot, cap, timeout, config);
assert.equal(changed.status, 'SOLVED_INTEGER');
assert.equal(approx.status, 'SOLVED_FLOAT64');
assert.equal(changed.states, approx.states);
assert.equal(changed.actions['score:balut:50'], 0n);
assert(Object.values(changed.actions).some((q) => q !== 0n && q !== -2n * changed.denominator));
for (const [id, q] of Object.entries(changed.actions)) {
  assert(Math.abs(Number(q) / Number(changed.denominator) - approx.actions[id]) < 1e-10);
}

const shorter = { ...root, scorecard: { ...possibleBalut, fullHouse: [0, 0, 0, 0] } };
for (const rollsRemaining of [0, 1, 2]) {
  const pos = { ...shorter, rollsRemaining };
  const n = nativeProbe(extended, pos, cap, timeout, config);
  const old = nativeProbe(legacy, pos, cap, timeout);
  assert.equal(n.status, 'SOLVED_INTEGER');
  assert.equal(old.status, 'SOLVED_INTEGER');
  assert.equal(n.denominator, old.denominator);
  assert.deepEqual(n.actions, old.actions);
}
console.log('PASS: signed 10-turn denominator above 320 bits, nonconstant Float64 parity, cap and 7-turn integer parity');
