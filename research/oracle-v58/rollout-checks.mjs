import assert from 'node:assert/strict';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calculateScore } from '../../src/logic/scoring.js';
import { fairRollStream, play } from './paired-benchmark.mjs';
import { actionId, applyScore, pairedRollouts, rolloutScreen, suffixScore } from './rollout-screen.mjs';

const empty = () => Object.fromEntries(CATEGORIES.map((cat) => [cat, Array(4).fill(null)]));
const stream = fairRollStream(588000);
const reference = play(stream, 'v1');
let scorecard = empty();
for (let t = 0; t < 28; t++) {
  for (const [j, { action, dice, id }] of reference.trace[t].entries()) {
    assert.equal(actionId(action), id);
    if (t === 24 || t === 27) {
      // The exact same full-game innovations and deployed V1 policy must
      // yield the full-game result at every tested mid-turn checkpoint.
      const root = { scorecard, currentDice: dice, rollsRemaining: 2 - j, turnsRemaining: 28 - t };
      assert.equal(suffixScore(root, action, stream), reference.totalBig);
    }
  }
  const last = reference.trace[t].at(-1);
  scorecard = applyScore(scorecard, last.dice, last.action);
}

const filled = Object.fromEntries(CATEGORIES.map((cat) => [cat, Array(4).fill(cat === 'choice' ? 20 : 0)]));
filled.fives[3] = null;
const root = { scorecard: filled, currentDice: [1, 1, 1, 1, 1], rollsRemaining: 1, turnsRemaining: 1 };
const zero = { type: 'SCORE_NOW', category: 'fives', score: 0 };
const reroll = { type: 'REROLL', held: [] };
const forcedFuture = (p) => {
  assert.deepEqual(p.currentDice, [5, 5, 5, 5, 5]);
  assert.equal(p.rollsRemaining, 0);
  return { type: 'SCORE_NOW', category: 'fives', score: calculateScore('fives', p.currentDice) };
};
const innovations = structuredClone(stream);
innovations[27][2] = [5, 5, 5, 5, 5];
const prior = structuredClone(root.scorecard);
assert.equal(suffixScore(root, reroll, innovations, forcedFuture), -2);
assert.deepEqual(root.scorecard, prior);
assert.throws(() => suffixScore(root, { type: 'REROLL', held: [2] }, innovations, forcedFuture));
assert.throws(() => suffixScore({ ...root, rollsRemaining: 0 }, reroll, innovations, forcedFuture));
assert.throws(() => pairedRollouts({ ...root, turnsRemaining: 2 }, zero, reroll, 4, 100));

const a = pairedRollouts(root, zero, reroll, 8, 15900000);
assert.deepEqual(pairedRollouts(root, zero, reroll, 8, 15900000), a);
const b = pairedRollouts(root, reroll, zero, 8, 15900000);
assert.deepEqual(b.pairs.map(({ delta }) => delta === 0 ? 0 : -delta), a.pairs.map(({ delta }) => delta));
const self = pairedRollouts(root, reroll, reroll, 8, 15900000);
assert(self.pairs.every(({ delta }) => delta === 0));
assert.equal(rolloutScreen({ ...root, rollsRemaining: 0 }, 8, 15900000).status, 'NO_CHALLENGER');
console.log('PASS: V1 replay at roll checkpoints, conditional rerolls, root immutability and paired symmetry');
