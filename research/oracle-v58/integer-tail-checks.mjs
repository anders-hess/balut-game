import assert from 'node:assert/strict';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { evaluate } from './action-bellman.mjs';
import { nativeProbe } from './native-tail-probe.mjs';

const [native] = process.argv.slice(2);
assert(native);
const blank = () => Object.fromEntries(CATEGORIES.map((cat) => [cat, Array(4).fill(cat === 'choice' ? 20 : 0)]));
const negative = blank();
negative.fours[0] = null;
const nearBonus = {
  fours: [20, 16, 16, null],
  fives: [15, 20, 20, null],
  sixes: [24, 24, 24, 6],
  straight: [15, 15, 20, 15],
  fullHouse: [7, 8, 9, null],
  choice: [25, 26, 27, null],
  balut: [30, 0, 0, 0],
};
const missing = [negative,
  { ...negative, choice: [20, 20, 20, null] },
  { ...nearBonus, fives: [15, 20, 20, 10] }, nearBonus];
let comparisons = 0;
for (const [i, scorecard] of missing.entries()) {
  for (const rollsRemaining of [0, 1, 2]) {
    const currentDice = [[1, 3, 5, 5, 6], [1, 2, 3, 4, 5], [2, 2, 3, 3, 3], [6, 6, 6, 6, 6]][i];
    const position = { scorecard, currentDice, rollsRemaining };
    const exact = evaluate({ ...position, lookahead: i + 1 });
    const got = nativeProbe(native, position, 200000, 25000);
    assert.equal(got.status, 'SOLVED_INTEGER');
    assert.equal(got.denominator, exact.denominator);
    for (const { id, lower } of exact.actions) {
      assert.equal(got.actions[id], lower, id);
      comparisons++;
    }
    if (i === 0 && rollsRemaining === 0) {
      assert.equal(got.denominator, 1n);
      assert.equal(got.actions['score:fours:0'], -2n);
    }
  }
}
const capped = { scorecard: nearBonus, currentDice: [1, 2, 3, 4, 5], rollsRemaining: 2 };
assert.deepEqual(nativeProbe(native, capped, 1, 10000), { status: 'STATE_LIMIT' });
console.log('PASS: ' + comparisons + ' exact integer vs independent JS Qs, including negative terminal BP and cap');
