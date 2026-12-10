import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { applyReroll, fairRollStream, summarize } from './paired-benchmark.mjs';
import { actionId, applyScore, suffixScore } from './rollout-screen.mjs';

const load = name => JSON.parse(readFileSync(name));
const archive = load(new URL('./opening-hold-screen-results.json', import.meta.url));
const accepted = archive.rows.filter(r => r.chosen);
assert.equal(accepted.length, 1);
const [row] = accepted;
const design = { seed: 136000000, n: 48, block: 6, tail: 7, cap: 100000, timeoutMs: 12000 };
assert(design.seed > archive.design.paths + archive.design.histograms * archive.design.stride);
const rootDice = row.key.split('').map(Number);
const empty = Object.fromEntries(CATEGORIES.map(c => [c, Array(4).fill(null)]));
const denominator = 7776 ** 2;
const DEN = BigInt(denominator) * 7776n ** BigInt(design.tail * 3);
const opening = { currentDice: rootDice, scorecard: empty, turnsRemaining: 28, rollsRemaining: 2 };
const { guide } = cachedV1Guide();
assert.equal(actionId(guide(opening)), row.id);
const hold = id => ({ type: 'REROLL', held: [...id.slice(5)].flatMap((n, i) => Array(Number(n)).fill(i + 1)) });

function forEachOutcome(dice, held, visit) {
  const available = held.slice(), loose = [];
  for (const [i, die] of dice.entries()) {
    const j = available.indexOf(die);
    if (j === -1) loose.push(i);
    else available.splice(j, 1);
  }
  assert(!available.length && loose.length > 0);
  const next = dice.slice(), weight = 6 ** held.length;
  const walk = step => {
    if (step === loose.length) { visit(next, weight); return; }
    for (let die = 1; die <= 6; die++) { next[loose[step]] = die; walk(step + 1); }
  };
  walk(0);
}
function distribution(firstHold) {
  const weights = new Map(), examples = new Map(), last = new Map();
  function count(dice, action, mass) {
    assert.equal(action.type, 'SCORE_NOW');
    const id = actionId(action);
    weights.set(id, (weights.get(id) ?? 0) + mass);
    if (!examples.has(id)) examples.set(id, applyScore(empty, dice, action));
  }
  forEachOutcome(rootDice, firstHold.held, (dice, firstMass) => {
    const action = guide({ ...opening, currentDice: dice, rollsRemaining: 1 });
    if (action.type === 'SCORE_NOW') { count(dice, action, firstMass * 7776); return; }
    forEachOutcome(dice, action.held, (final, secondMass) => {
      const key = final.join('');
      if (!last.has(key)) last.set(key, guide({ ...opening, currentDice: final, rollsRemaining: 0 }));
      count(final, last.get(key), firstMass * secondMass);
    });
  });
  assert.equal([...weights.values()].reduce((a, b) => a + b, 0), denominator);
  return { weights, examples };
}
function signed() {
  const x = distribution(hold(row.id)), y = distribution(hold(row.b));
  const outcomes = [...new Set([...x.weights.keys(), ...y.weights.keys()])].sort()
    .map(id => ({
      id, baseline: x.weights.get(id) ?? 0, alternative: y.weights.get(id) ?? 0,
      scorecard: x.examples.get(id) ?? y.examples.get(id),
    }));
  const total = field => outcomes.reduce((s, o) => s + o[field], 0);
  assert.equal(total('baseline'), denominator);
  assert.equal(total('alternative'), denominator);
  // Independently check the optimized ordered enumerator against 7,776
  // explicit physical innovations for the two fixed root holds.
  for (const id of [row.id, row.b]) {
    const held = hold(id).held, optimized = new Map(), reference = new Map();
    const inc = (m, k, v) => m.set(k, (m.get(k) ?? 0) + v);
    forEachOutcome(rootDice, held, (d, w) => inc(optimized, d.join(''), w));
    for (let j = 0; j < 7776; j++) {
      const input = Array.from({ length: 5 }, (_, i) => Math.floor(j / (6 ** i)) % 6 + 1);
      inc(reference, applyReroll(rootDice, held, input).join(''), 1);
    }
    assert.deepEqual(optimized, reference);
  }
  return outcomes;
}
function block(binary, offset) {
  const outcomes = signed().filter(o => o.baseline !== o.alternative);
  const memo = new Map();
  return Array.from({ length: design.block }, (_, j) => {
    const seed = design.seed + offset + j, stream = fairRollStream(seed);
    const statuses = {};
    let sampled = 0, integrated = 0n;
    for (const o of outcomes) {
      const weight = o.alternative - o.baseline;
      const position = { scorecard: o.scorecard, currentDice: stream[1][0], turnsRemaining: 27, rollsRemaining: 2 };
      let card;
      const result = suffixScore(position, guide(position), stream, guide, p => {
        if (p.turnsRemaining === design.tail && p.rollsRemaining === 2) card = p.scorecard;
      });
      assert(card);
      sampled += weight * result;
      const key = JSON.stringify(card);
      if (!memo.has(key)) {
        const x = nativeProbe(binary, { scorecard: card, currentDice: [1, 2, 3, 4, 5],
          turnsRemaining: design.tail, rollsRemaining: 2 }, design.cap, design.timeoutMs, { beforeRoll: true });
        if (x.turnStart) assert.equal(x.turnStart.denominator * BigInt(denominator), DEN);
        memo.set(key, { status: x.status, value: x.turnStart?.numerator });
      }
      const { status, value } = memo.get(key);
      statuses[status] = (statuses[status] ?? 0) + 1;
      if (value !== undefined) integrated += BigInt(weight) * value;
    }
    return { seed, sampled, statuses, integrated: statuses.SOLVED_INTEGER === outcomes.length ? String(integrated) : null };
  });
}
function check(rows, dist) {
  const changed = dist.filter(o => o.baseline !== o.alternative).length;
  assert.equal(rows.length, design.n);
  for (const [i, row] of rows.entries()) {
    assert.equal(row.seed, design.seed + i);
    assert(Number.isSafeInteger(row.sampled));
    assert.equal(Object.values(row.statuses).reduce((a, b) => a + b, 0), changed);
    assert.equal(row.integrated !== null, row.statuses.SOLVED_INTEGER === changed);
  }
  const done = rows.filter(r => r.integrated !== null);
  const hybrid = rows.length === done.length ?
    summarize(rows.map(r => Number(BigInt(r.integrated)) / Number(DEN))) : null;
  const incidence = row.mass / archive.design.diceOrders;
  return { successorStates: dist.length, changedStates: changed,
    exactValues: rows.reduce((s, r) => s + (r.statuses.SOLVED_INTEGER ?? 0), 0),
    expectedValues: design.n * changed, completePrefixes: done.length,
    v1Continuation: summarize(rows.map(r => r.sampled / denominator)), hybrid,
    incidence, openingWeighted: hybrid ? hybrid.mean * incidence : null };
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--merge') {
  const rows = rest.flatMap(load), dist = signed();
  console.log(JSON.stringify({ design, root: row.key, baseline: row.id, alternative: row.b, denominator,
    integratedDenominator: String(DEN), distribution: dist.map(({ scorecard, ...o }) => o),
    rows, summary: check(rows, dist) }, null, 2));
} else if (mode === '--frozen') {
  const a = load(new URL('./opening-hold-integrated-results.json', import.meta.url)), dist = signed();
  assert.deepEqual(a.design, design); assert.deepEqual(a.summary, check(a.rows, dist));
  assert.deepEqual(a.distribution, dist.map(({ scorecard, ...o }) => o));
  console.log('PASS: independently checked ordered transitions, successor mass and exact tail accounting');
} else {
  console.log(JSON.stringify(block(mode, Number(rest[0]))));
}
