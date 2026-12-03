import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calculateScore, calcTotals } from '../../src/logic/scoring.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { evaluate } from './action-bellman.mjs';

const native = process.argv[2];
assert(native, 'pass the path to the v47 native reference executable');
const started = performance.now();
const empty = () => Object.fromEntries(CATEGORIES.map((cat) => [cat, Array(4).fill(null)]));
const asNumber = (x, result) => Number(x) / Number(result.denominator);
const idOfV1 = (a) => a.type === 'SCORE_NOW' ? 'score:' + a.category + ':' + a.smallPoints :
  'hold:' + Array.from({ length: 6 }, (_, i) => a.held.filter((d) => d === i + 1).length).join('');
const countPositive = (row) => row.filter((v) => v > 0).length;
const summarize = (c) => {
  const { totalSmall, categoryTotals } = calcTotals(c);
  return [
    ...CATEGORIES.map((cat) => c[cat].filter((x) => x === null).length),
    ...['fours', 'fives', 'sixes', 'choice'].map((cat) => categoryTotals[cat]),
    ...['straight', 'fullHouse', 'balut'].map((cat) => countPositive(c[cat])),
    totalSmall,
  ];
};
function reference({ scorecard, currentDice, rollsRemaining }) {
  const raw = JSON.parse(execFileSync(native, [
    ...summarize(scorecard), ...currentDice, rollsRemaining, 45000,
  ].map(String), { encoding: 'utf8', timeout: 17000 }));
  assert.equal(raw.status, 'EXACT_FLOAT64');
  return Object.fromEntries(Object.entries(raw.actions).map(([id, q]) => [
    id.replace(/^score:(\d):/, (_, n) => 'score:' + CATEGORIES[Number(n)] + ':'), q,
  ]));
}

const opening = { scorecard: empty(), currentDice: [1, 3, 4, 4, 5], rollsRemaining: 2 };
const op = evaluate(opening);
assert.equal(op.status, 'BOUNDED');
assert.equal(op.actions.length, 30);
assert.equal(op.actions.filter((a) => a.type === 'REROLL').length, 23);
assert.equal(op.actions.filter((a) => a.type === 'SCORE_NOW' && a.score === 0).length, 4);
assert(op.actions.every((a) => a.lower >= -2n * op.denominator && a.upper <= 32n * op.denominator));
assert.equal(op.optimalActionIds.length, 0);

let seed = 0xdec3058;
const rnd = (n) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor(seed / 2 ** 32 * n);
};
const dice = () => Array.from({ length: 5 }, () => rnd(6) + 1);
const makeCard = (remaining) => {
  const c = empty();
  const slots = CATEGORIES.flatMap((cat) => Array.from({ length: 4 }, (_, i) => [cat, i]));
  for (let i = slots.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  for (const [cat, i] of slots.slice(remaining)) c[cat][i] = calculateScore(cat, dice()) ?? 0;
  return c;
};

const late = { positions: 0, actions: 0, v2StrictWins: 0, ties: 0, v1MissingActions: 0,
  maxV1Regret: 0, meanV1Regret: 0, example: null };
const medium = { positions: 0, actions: 0, tightened: 0 };
let largestDiff = 0;
for (const remaining of [1, 2, 3, 4]) {
  const n = remaining <= 2 ? 30 : 4;
  for (let i = 0; i < n; i++) {
    const scorecard = i < 18 || remaining > 2 ? makeCard(remaining) : {
      fours: [20, 16, 16, 0],
      fives: [15, 20, 20, remaining === 2 ? null : 10],
      sixes: [24, 24, 24, 0],
      straight: [15, 15, 20, 0],
      fullHouse: [0, 0, 0, 0],
      choice: [25, 26, 27, null],
      balut: i % 2 === 0 ? [0, 0, 0, 0] : [30, 0, 0, 0],
    };
    const position = { scorecard, currentDice: dice(), rollsRemaining: i % 3 };
    const exact = reference(position);
    const out = evaluate({ ...position, lookahead: 2 });
    assert.deepEqual(out.actions.map((a) => a.id).sort(), Object.keys(exact).sort());
    for (const a of out.actions) {
      const q = exact[a.id];
      const lower = asNumber(a.lower, out);
      const upper = asNumber(a.upper, out);
      assert(q + 1e-10 >= lower && q - 1e-10 <= upper, [a.id, lower, q, upper].join(' '));
      if (remaining <= 2) {
        assert.equal(a.lower, a.upper);
        late.actions++;
        largestDiff = Math.max(largestDiff, Math.abs(lower - q));
      } else {
        medium.actions++;
      }
    }
    const shallow = evaluate({ ...position, lookahead: 1 });
    const map = new Map(shallow.actions.map((a) => [a.id, a]));
    for (const a of out.actions) {
      const b = map.get(a.id);
      if (remaining > 2) {
        const lo = a.lower * shallow.denominator - b.lower * out.denominator;
        const hi = b.upper * out.denominator - a.upper * shallow.denominator;
        assert(lo >= 0n && hi >= 0n);
        if (lo > 0n || hi > 0n) medium.tightened++;
      }
    }
    if (remaining <= 2) {
      assert.equal(out.status, 'EXACT');
      late.positions++;
      const v1 = recommend(position).actions[0];
      if (!v1) { late.v1MissingActions++; continue; }
      const topId = idOfV1(v1);
      assert(topId in exact, topId);
      const regret = Math.max(...Object.values(exact)) - exact[topId];
      if (regret > 1e-10) {
        late.v2StrictWins++;
        late.example ??= { dice: position.currentDice, rollsRemaining: position.rollsRemaining,
          v1: topId, exactTop: out.optimalActionIds, regret };
      } else late.ties++;
      late.maxV1Regret = Math.max(late.maxV1Regret, regret);
      late.meanV1Regret += regret;
    } else {
      medium.positions++;
    }
  }
}
late.meanV1Regret /= (late.positions - late.v1MissingActions);

const extended = { positions: 0, actions: 0, maxFloatDiff: 0, maxMs: 0, strictV1Regret: 0 };
for (const remaining of [3, 4]) {
  for (let i = 0; i < 12; i++) {
    // Half are randomized; half keep several bonuses live with 3-4 open cells.
    const scorecard = i < 6 ? makeCard(remaining) : {
      fours: [20, 16, 16, null],
      fives: [15, 20, 20, null],
      sixes: [24, 24, 24, remaining === 4 ? null : 0],
      straight: [15, 15, 20, 0],
      fullHouse: [0, 0, 0, 0],
      choice: [25, 26, 27, null],
      balut: i % 2 === 0 ? [0, 0, 0, 0] : [30, 0, 0, 0],
    };
    const position = { scorecard, currentDice: dice(), rollsRemaining: i % 3 };
    const exact = reference(position);
    const start = performance.now();
    const out = evaluate({ ...position, lookahead: remaining });
    extended.maxMs = Math.max(extended.maxMs, performance.now() - start);
    assert.equal(out.status, 'EXACT');
    assert.deepEqual(out.actions.map((a) => a.id).sort(), Object.keys(exact).sort());
    const permuted = Object.fromEntries(CATEGORIES.map((cat) => [cat, scorecard[cat].slice().reverse()]));
    const other = evaluate({ ...position, scorecard: permuted, lookahead: remaining });
    assert.deepEqual(out.actions.map(({ id, lower }) => [id, lower]),
      other.actions.map(({ id, lower }) => [id, lower]));
    for (const a of out.actions) {
      assert.equal(a.lower, a.upper);
      const diff = Math.abs(asNumber(a.lower, out) - exact[a.id]);
      assert(diff <= 1e-10, [a.id, asNumber(a.lower, out), exact[a.id]].join(' '));
      extended.maxFloatDiff = Math.max(extended.maxFloatDiff, diff);
      extended.actions++;
    }
    const v1 = idOfV1(recommend(position).actions[0]);
    const baseline = out.actions.find(({ id }) => id === v1);
    assert(baseline, v1);
    if (out.actions[0].lower > baseline.lower) extended.strictV1Regret++;
    extended.positions++;
  }
}

const terminal = makeCard(0);
assert.deepEqual(evaluate({ ...opening, scorecard: terminal }), {
  status: 'TERMINAL', totalBigPoints: calcTotals(terminal).totalBig, actions: [],
});
assert.throws(() => evaluate({ ...opening, currentDice: [1, 2, 3, 4, 7] }), TypeError);
assert.equal(evaluate({ ...opening, scorecard: { ...empty(), choice: [0, null, null, null] } }).remaining, 27);
assert.throws(() => evaluate({ ...opening, scorecard: { ...empty(), choice: [1, null, null, null] } }), TypeError);
console.log(JSON.stringify({ opening: { actions: op.actions.length, certified: op.optimalActionIds.length,
  pruned: op.strictlyPruned.length }, late, remaining3To4: medium, extended, largestDiff,
  elapsedSeconds: (performance.now() - started) / 1000 }, null, 2));
