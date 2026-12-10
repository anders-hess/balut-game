import assert from 'node:assert/strict';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calculateScore } from '../../src/logic/scoring.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId, pairedRollouts } from './rollout-screen.mjs';

const seeded = fairRollStream(589000);
const timing = {};
function check(position) {
  const started = performance.now();
  const standard = recommend(position).actions[0];
  const baselineMs = performance.now() - started;
  const fastStarted = performance.now();
  const fast = fastV1Guide(position);
  const fastMs = performance.now() - fastStarted;
  assert.equal(actionId(fast), actionId(standard));
  assert.equal(fast.bpiv, standard.bpiv);
  const row = timing[position.rollsRemaining] ??= [];
  row.push({ baselineMs, fastMs });
}
let state = 0x589005;
const rnd = (n) => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return Math.floor(state / 2 ** 32 * n); };
const dice = () => Array.from({ length: 5 }, () => rnd(6) + 1);
const near = {
  fours: [20, 16, 16, 0], fives: [15, 20, 20, 10], sixes: [24, 24, 24, 6],
  straight: [15, 15, 20, 15], fullHouse: [7, 8, 9, 0],
  choice: [25, 26, 27, 21], balut: [30, 0, 0, 0],
};
for (const remaining of [1, 2, 4, 7, 12, 16, 20, 24, 28]) {
  for (let b = 0; b < 6; b++) {
    const scorecard = b % 2 === 0 ? structuredClone(near) : Object.fromEntries(CATEGORIES.map((cat) =>
      [cat, Array.from({ length: 4 }, () => calculateScore(cat, dice()) ?? 0)]));
    const slots = Array.from({ length: 28 }, (_, i) => i);
    for (let j = 0; j < remaining; j++) {
      const k = j + rnd(slots.length - j);
      [slots[j], slots[k]] = [slots[k], slots[j]];
      const slot = slots[j];
      scorecard[CATEGORIES[Math.floor(slot / 4)]][slot % 4] = null;
    }
    const currentDice = seeded[(remaining + b) % 28][b % 3];
    for (const rollsRemaining of [0, 1, 2]) {
      check({ scorecard, currentDice, rollsRemaining, turnsRemaining: remaining });
    }
  }
}

const card = structuredClone(near);
card.sixes[3] = card.choice[3] = null;
const pos = { scorecard: card, currentDice: [6, 5, 6, 2, 1], rollsRemaining: 2, turnsRemaining: 2 };
const baseline = recommend(pos).actions[0];
const challenger = { type: 'SCORE_NOW', category: 'choice', score: 20 };
assert.deepEqual(pairedRollouts(pos, baseline, challenger, 12, 19589000),
  pairedRollouts(pos, baseline, challenger, 12, 19589000, fastV1Guide));
const rs = (a) => a.reduce((acc, n) => acc + n, 0);
console.log(JSON.stringify(Object.fromEntries(Object.entries(timing).map(([rolls, samples]) => {
  const reference = rs(samples.map(({ baselineMs }) => baselineMs));
  const fast = rs(samples.map(({ fastMs }) => fastMs));
  return [rolls, { positions: samples.length, referenceMeanMs: reference / samples.length,
    fastMeanMs: fast / samples.length, speedup: reference / fast }];
})), null, 2));
