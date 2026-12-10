import assert from 'node:assert/strict';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calculateScore, calcTotals, getTargetColumn } from '../../src/logic/scoring.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { evaluate, evaluateFeasibleSchedule, dedicatedScoreMass, FOCUS_TURN_DENOMINATOR } from './action-bellman.mjs';
import { nativeProbe } from './native-tail-probe.mjs';

const [native] = process.argv.slice(2);
assert(native);
const roll = [1, 3, 4, 4, 5];
const empty = () => Object.fromEntries(CATEGORIES.map((cat) => [cat, Array(4).fill(null)]));
const baselineId = (a) => a.type === 'SCORE_NOW' ? 'score:' + a.category + ':' + a.smallPoints :
  'hold:' + Array.from({ length: 6 }, (_, i) => a.held.filter((x) => x === i + 1).length).join('');
for (const cat of CATEGORIES) {
  const d = dedicatedScoreMass(cat);
  assert(d.every((x) => x >= 0n));
  assert.equal(d.reduce((a, n) => a + n, 0n), FOCUS_TURN_DENOMINATOR);
}
for (const [cat, point] of [['fours', 4], ['fives', 5], ['sixes', 6]]) {
  const masses = dedicatedScoreMass(cat);
  for (const [k, binom] of [1n, 5n, 10n, 10n, 5n, 1n].entries()) {
    assert.equal(masses[k * point], binom * 91n ** BigInt(k) * 125n ** BigInt(5 - k));
  }
}

const full = {
  fours: [20, 16, 16, 0], fives: [15, 20, 20, 10], sixes: [24, 24, 24, 6],
  straight: [15, 15, 20, 15], fullHouse: [7, 8, 9, 0],
  choice: [25, 26, 27, 21], balut: [30, 0, 0, 0],
};
for (const cat of CATEGORIES) {
  const card = structuredClone(full);
  card[cat][3] = null;
  const position = { scorecard: card, currentDice: roll, rollsRemaining: 2 };
  assert.deepEqual(evaluateFeasibleSchedule(position).actions.map(({ id, lower }) => [id, lower]),
    evaluate(position).actions.map(({ id, lower }) => [id, lower]));
}

// Independently sum every score from one focused future slot using the real
// scorer and final totals. This exercises the category terms and total bonus
// under the same distribution, without reusing the schedule payoff formula.
for (const focus of CATEGORIES) {
  const scored = focus === 'choice' ? 'straight' : 'choice';
  const card = structuredClone(full);
  card[scored][3] = card[focus][3] = null;
  const position = { scorecard: card, currentDice: roll, rollsRemaining: 0 };
  const out = evaluateFeasibleSchedule(position);
  const a = out.actions.find(({ category }) => category === scored);
  const stopped = structuredClone(card);
  stopped[scored][getTargetColumn(stopped, scored, a.score)] = a.score;
  const expected = dedicatedScoreMass(focus).reduce((sum, mass, score) => {
    const final = structuredClone(stopped);
    final[focus][getTargetColumn(final, focus, score)] = score;
    return sum + BigInt(calcTotals(final).totalBig) * mass;
  }, 0n);
  assert.equal(out.denominator, FOCUS_TURN_DENOMINATOR);
  assert.equal(a.lower, expected);
}

const twoCard = structuredClone(full);
twoCard.fours[3] = twoCard.choice[3] = null;
for (const rollsRemaining of [0, 1, 2]) {
  const pos = { scorecard: twoCard, currentDice: roll, rollsRemaining };
  const fullTwo = evaluateFeasibleSchedule({ ...pos, adaptiveTurns: 2 });
  const expected = evaluate(pos);
  assert.equal(fullTwo.status, 'EXACT');
  assert.equal(fullTwo.denominator, expected.denominator);
  assert.deepEqual(fullTwo.actions.map(({ id, lower }) => [id, lower]),
    expected.actions.map(({ id, lower }) => [id, lower]));
}

let state = 0x585001;
const rnd = (n) => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return Math.floor(state / 2 ** 32 * n); };
const dice = () => Array.from({ length: 5 }, () => rnd(6) + 1);
const result = { positions: 0, actions: 0, improvedPhysicalLower: 0,
  scheduleBestExact: 0, v1BestExact: 0, betterThanV1: 0, worseThanV1: 0, tiedV1: 0,
  maxScheduleRegret: 0, maxV1Regret: 0 };
const adaptive = { actions: 0, tighter: 0, bestExact: 0, betterThanV1: 0, worseThanV1: 0, tiedV1: 0,
  maxRegret: 0, meanRegret: 0 };
let scheduleRegretSum = 0;
let baselineRegretSum = 0;
for (const remaining of [4, 5, 6, 7]) for (let i = 0; i < 4; i++) {
  // Alternate a deliberately near-threshold sheet and legal randomized scores.
  const card = i % 2 === 0 ? structuredClone(full) :
    Object.fromEntries(CATEGORIES.map((cat) => [cat, Array.from({ length: 4 }, () =>
      calculateScore(cat, dice()) ?? 0)]));
  const indices = Array.from({ length: 28 }, (_, k) => k);
  for (let j = 0; j < remaining; j++) {
    const k = j + rnd(indices.length - j);
    [indices[j], indices[k]] = [indices[k], indices[j]];
    card[CATEGORIES[Math.floor(indices[j] / 4)]][indices[j] % 4] = null;
  }
  const position = { scorecard: card, currentDice: dice(), rollsRemaining: i % 3, turnsRemaining: remaining };
  const lower = evaluateFeasibleSchedule(position);
  const two = evaluateFeasibleSchedule({ ...position, adaptiveTurns: 2 });
  assert.equal(two.denominator, lower.denominator);
  const twoById = new Map(two.actions.map((a) => [a.id, a.lower]));
  const frontier = evaluate({ ...position, lookahead: 1 });
  const exact = nativeProbe(native, position, 200000, 25000);
  assert.equal(exact.status, 'SOLVED_INTEGER');
  assert.equal(exact.denominator, lower.denominator);
  assert.deepEqual(lower.actions.map(({ id }) => id).sort(), Object.keys(exact.actions).sort());
  for (const a of lower.actions) {
    const b = frontier.actions.find(({ id }) => id === a.id);
    assert(a.lower * frontier.denominator >= b.lower * lower.denominator);
    assert(a.lower <= exact.actions[a.id]);
    assert(a.lower <= twoById.get(a.id));
    assert(twoById.get(a.id) <= exact.actions[a.id]);
    adaptive.actions++;
    if (twoById.get(a.id) > a.lower) adaptive.tighter++;
    if (a.lower * frontier.denominator > b.lower * lower.denominator) result.improvedPhysicalLower++;
    result.actions++;
  }
  const v1 = baselineId(recommend(position).actions[0]);
  const v1Lower = lower.actions.find(({ id }) => id === v1);
  assert(v1Lower);
  const selected = lower.actions[0].lower > v1Lower.lower ? lower.actions[0].id : v1;
  const best = Object.values(exact.actions).reduce((a, b) => a > b ? a : b);
  const ours = exact.actions[selected];
  const base = exact.actions[v1];
  if (ours === best) result.scheduleBestExact++;
  if (base === best) result.v1BestExact++;
  if (ours > base) result.betterThanV1++;
  else if (ours < base) result.worseThanV1++;
  else result.tiedV1++;
  result.maxScheduleRegret = Math.max(result.maxScheduleRegret, Number(best - ours) / Number(exact.denominator));
  result.maxV1Regret = Math.max(result.maxV1Regret, Number(best - base) / Number(exact.denominator));
  const deepId = two.actions[0].lower > twoById.get(v1) ? two.actions[0].id : v1;
  const deep = exact.actions[deepId];
  if (deep === best) adaptive.bestExact++;
  if (deep > base) adaptive.betterThanV1++;
  else if (deep < base) adaptive.worseThanV1++;
  else adaptive.tiedV1++;
  const regret = Number(best - deep) / Number(exact.denominator);
  adaptive.meanRegret += regret;
  adaptive.maxRegret = Math.max(adaptive.maxRegret, regret);
  scheduleRegretSum += Number(best - ours) / Number(exact.denominator);
  baselineRegretSum += Number(best - base) / Number(exact.denominator);
  result.positions++;
}
const opening = evaluateFeasibleSchedule({ scorecard: empty(), currentDice: roll, rollsRemaining: 2 });
assert.equal(opening.status, 'FEASIBLE_LOWER');
assert.equal(opening.actions.length, 30);
assert(opening.actions[0].lower > -2n * opening.denominator);
const opening2 = evaluateFeasibleSchedule({
  scorecard: empty(), currentDice: roll, rollsRemaining: 2, adaptiveTurns: 2,
});
assert(opening2.actions.every(({ id, lower }) => lower >= opening.actions.find((a) => a.id === id).lower));
const bp = (out) => Number(out.actions[0].lower * 1000000n / out.denominator) / 1000000;
adaptive.meanRegret /= result.positions;
console.log(JSON.stringify({ ...result, adaptive,
  meanScheduleRegret: scheduleRegretSum / result.positions, meanV1Regret: baselineRegretSum / result.positions,
  openingBestLowerDecimal: bp(opening), adaptiveOpeningBestLowerDecimal: bp(opening2) }, null, 2));
