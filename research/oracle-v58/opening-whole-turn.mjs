import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { DIST, uniqueSubsets } from '../../src/logic/oracle/probabilities.js';
import { calculateScore } from '../../src/logic/scoring.js';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { actionId, applyScore, suffixScore } from './rollout-screen.mjs';

const load = name => JSON.parse(readFileSync(name));
const design = { trainSeed: 140000000, trainN: 128, testSeed: 142000000, testN: 256, blocks: 8 };
const D = 7776, SCALE = D ** 3;
assert(design.trainSeed + design.trainN <= design.testSeed);
const empty = Object.fromEntries(CATEGORIES.map(c => [c, Array(4).fill(null)]));
const roll = DIST[5].map(x => x.values);
const key = d => d.slice().sort((a, b) => a - b).join('');
const index = new Map(roll.map((d, i) => [key(d), i]));
const firstMass = DIST[5].map(r => Math.round(r.prob * D));
assert.equal(firstMass.reduce((s, w) => s + w, 0), D);
const channels = new Map();
const scoreRows = roll.map(d => CATEGORIES.map(category => {
  const action = { type: 'SCORE_NOW', category, smallPoints: calculateScore(category, d) ?? 0 };
  const id = actionId(action);
  if (!channels.has(id)) channels.set(id, { scorecard: applyScore(empty, d, action), action });
  return id;
}));
const ids = [...channels.keys()].sort();
const terminalIndex = new Map(ids.map((id, i) => [id, i]));
const reachable = roll.map((d, i) => [
  ...scoreRows[i].map(id => ({ id, next: terminalIndex.get(id) })),
  ...uniqueSubsets(d).filter(h => h.length < 5).map(held => {
    const id = actionId({ type: 'REROLL', held });
    const children = DIST[5 - held.length].map(r =>
      [index.get(key([...held, ...r.values])), Math.round(r.prob * D)]);
    assert.equal(children.reduce((s, x) => s + x[1], 0), D);
    assert(children.every(([j, w]) => Number.isInteger(j) && w > 0));
    return { id, children };
  }),
]);

function v1Policy() {
  const { guide } = cachedV1Guide();
  const act = (currentDice, rollsRemaining) => actionId(guide({
    currentDice, rollsRemaining, scorecard: empty, turnsRemaining: 28,
  }));
  const policy = [0, 1, 2].map(n => roll.map((d, i) => {
    const found = reachable[i].find(a => a.id === act(d, n));
    assert(found && (n > 0 || !found.children)); return found;
  }));
  // Verify that compressing ordered dice into histograms is valid for V1 on
  // this empty scorecard at every decision, not just at the initial roll.
  for (let j = 0; j < D; j++) {
    const d = Array.from({ length: 5 }, (_, i) => Math.floor(j / (6 ** i)) % 6 + 1);
    const i = index.get(key(d));
    for (let n = 0; n <= 2; n++) assert.equal(act(d, n), policy[n][i].id);
  }
  return policy;
}

function applyPlan(values, v1, optimize, v1Holds) {
  const nodes = [], plan = [];
  const exact = typeof values[0] === 'bigint';
  const int = x => exact ? BigInt(x) : x;
  const zero = int(0);
  for (let n = 0; n <= 2; n++) {
    nodes.push([]); plan.push([]);
    const scale = D ** n;
    for (let i = 0; i < roll.length; i++) {
      const q = a => a.children ? a.children.reduce((s, [j, w]) => s + int(w) * nodes[n - 1][j], zero) :
        int(scale) * values[a.next];
      const policy = optimize === true ? reachable[i].filter(a => n > 0 || !a.children) :
        optimize === 'roll' ? reachable[i].filter(a => a.id === v1[0][i].id || (n > 0 && a.children)) :
        optimize === 'score' && !v1[n][i].children ? reachable[i].filter(a => !a.children) :
        optimize === 'hold' && v1[n][i].children ? reachable[i].filter(a => a.children) :
        optimize === 'timing' && n > 0 ? [v1[0][i], v1Holds[n][i]] : [v1[n][i]];
      assert(policy.includes(v1[n][i]));
      let picked = v1[n][i], best = q(picked);
      for (const a of policy) {
        const candidate = q(a);
        if (candidate > best) { picked = a; best = candidate; }
      }
      assert(exact ? typeof best === 'bigint' : Number.isSafeInteger(best));
      nodes[n].push(best); plan[n].push(picked);
    }
  }
  return { plan, weightedNumerator: nodes[2].reduce((s, n, i) => s + n * int(firstMass[i]), zero) };
}

function mass(plan) {
  const weights = Array(ids.length).fill(0);
  let live = firstMass;
  for (let n = 2; n >= 0; n--) {
    const next = Array(roll.length).fill(0), scale = D ** n;
    for (let i = 0; i < roll.length; i++) {
      if (!live[i]) continue;
      const a = plan[n][i];
      if (!a.children) weights[a.next] += live[i] * scale;
      else for (const [j, w] of a.children) next[j] += live[i] * w;
    }
    live = next;
  }
  assert.equal(weights.reduce((s, w) => s + w, 0), SCALE);
  return weights;
}

function samples(start, n, signed = null) {
  const { guide } = cachedV1Guide();
  return Array.from({ length: n }, (_, j) => {
    const seed = start + j, stream = fairRollStream(seed);
    const values = ids.map((id, i) => {
      if (signed && !signed[i]) return 0;
      const p = { scorecard: channels.get(id).scorecard, rollsRemaining: 2,
        currentDice: stream[1][0], turnsRemaining: 27 };
      return suffixScore(p, guide(p), stream, guide);
    });
    const numerator = signed?.reduce((s, w, i) => s + w * values[i], 0);
    return signed ? { seed, numerator } : { seed, values };
  });
}
function checks(rows, seed, n) {
  assert.equal(rows.length, n);
  for (const [i, row] of rows.entries()) assert.equal(row.seed, seed + i);
}
function freeze(rows) {
  checks(rows, design.trainSeed, design.trainN);
  const sum = Array(ids.length).fill(0);
  for (const { values } of rows) {
    assert.equal(values.length, ids.length);
    for (let i = 0; i < values.length; i++) {
      assert(Number.isSafeInteger(values[i])); sum[i] += values[i];
    }
  }
  const v1 = v1Policy();
  const x = applyPlan(sum, v1, false), y = applyPlan(sum, v1, true);
  assert(y.weightedNumerator >= x.weightedNumerator);
  for (const obj of [x, y]) assert(Number.isSafeInteger(obj.weightedNumerator));
  const baseline = mass(x.plan), candidate = mass(y.plan);
  for (const [obj, weights] of [[x, baseline], [y, candidate]])
    assert.equal(weights.reduce((s, w, i) => s + w * sum[i], 0), obj.weightedNumerator);
  const signed = candidate.map((m, i) => m - baseline[i]);
  assert.equal(signed.reduce((s, w) => s + w, 0), 0);
  const actionChanges = x.plan.map((arr, n) => arr.reduce((s, a, i) => s + Number(a.id !== y.plan[n][i].id), 0));
  const initialChangeMass = x.plan[2].reduce((s, a, i) => s + (a.id !== y.plan[2][i].id ? firstMass[i] : 0), 0);
  return { design, ids, sum, baseline, candidate, signed, actionChanges, initialChangeMass,
    baselinePlan: x.plan.map(arr => arr.map(a => a.id)), candidatePlan: y.plan.map(arr => arr.map(a => a.id)),
    trainGain: (y.weightedNumerator - x.weightedNumerator) / (SCALE * design.trainN) };
}
function evaluate(report, rows) {
  assert.deepEqual(report.design, design); assert.deepEqual(report.ids, ids);
  checks(rows, design.testSeed, design.testN);
  assert(rows.every(r => Number.isSafeInteger(r.numerator)));
  return summarize(rows.map(r => r.numerator / SCALE));
}
export function fitExactOpening(values) {
  assert(values.length === ids.length && values.every(x => typeof x === 'bigint'));
  const v1 = v1Policy();
  const x = applyPlan(values, v1, false), y = applyPlan(values, v1, true);
  assert(y.weightedNumerator >= x.weightedNumerator);
  const baseline = mass(x.plan), candidate = mass(y.plan);
  for (const [obj, weights] of [[x, baseline], [y, candidate]])
    assert.equal(weights.reduce((s, w, i) => s + BigInt(w) * values[i], 0n), obj.weightedNumerator);
  const initMass = x.plan[2].reduce((s, a, i) => s + (a.id !== y.plan[2][i].id ? firstMass[i] : 0), 0);
  return { ids, baseline, candidate, initMass,
    gains: String(y.weightedNumerator - x.weightedNumerator),
    actionChanges: x.plan.map((arr, n) => arr.reduce((s, a, i) => s + Number(a.id !== y.plan[n][i].id), 0)),
    candidatePlan: y.plan.map(arr => arr.map(a => a.id)) };
}

export function openingFactorMass(values) {
  assert(values.length === ids.length && values.every(Number.isSafeInteger));
  const v1 = v1Policy();
  return Object.fromEntries(Object.entries({ baseline: false, roll: 'roll', score: 'score', full: true })
    .map(([name, choice]) => {
      const result = applyPlan(values, v1, choice);
      const weights = mass(result.plan);
      assert.equal(weights.reduce((s, w, i) => s + w * values[i], 0), result.weightedNumerator);
      return [name, weights];
    }));
}

export function openingRerollMass(values) {
  return openingRerollDesign(values).mass;
}

export function openingRerollDesign(values) {
  assert(values.length === ids.length && values.every(Number.isSafeInteger));
  const v1 = v1Policy(), { guide } = cachedV1Guide();
  const v1Holds = [null, ...[1, 2].map(n => roll.map((currentDice, i) => {
    const id = actionId(guide({ currentDice, rollsRemaining: n,
      scorecard: empty, turnsRemaining: 28 }, { rerollOnly: true }));
    const best = reachable[i].find(a => a.id === id);
    assert(best?.children);
    if (v1[n][i].children) assert.equal(best.id, v1[n][i].id);
    return best;
  }))];
  const massByArm = {}, plans = {};
  for (const [name, choice] of Object.entries({ baseline: false, hold: 'hold', timing: 'timing', reroll: 'roll' })) {
    const result = applyPlan(values, v1, choice, v1Holds);
    const weights = mass(result.plan);
    assert.equal(weights.reduce((s, w, i) => s + w * values[i], 0), result.weightedNumerator);
    massByArm[name] = weights;
    plans[name] = result.plan.map(layer => layer.map(a => a.id));
  }
  return { mass: massByArm, plans };
}

export function openingSuccessor(id) {
  const x = channels.get(id);
  assert(x, 'unreachable first-turn successor');
  return x.scorecard;
}
export { SCALE as openingMass };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, ...rest] = process.argv.slice(2);
  if (mode === '--train') console.log(JSON.stringify(samples(design.trainSeed + Number(rest[0]), design.trainN / design.blocks)));
  else if (mode === '--freeze') console.log(JSON.stringify(freeze(rest.flatMap(load))));
  else if (mode === '--test') {
    const { signed } = load(rest[0]);
    console.log(JSON.stringify(samples(design.testSeed + Number(rest[1]), design.testN / design.blocks, signed)));
  } else if (mode === '--merge') {
    const report = load(rest[0]), rows = rest.slice(1).flatMap(load);
    console.log(JSON.stringify({ plan: report, heldOut: evaluate(report, rows), rows }, null, 2));
  } else if (mode === '--frozen') {
    const r = load(new URL('./opening-whole-turn-results.json', import.meta.url));
    assert.deepEqual(r.heldOut, evaluate(r.plan, r.rows));
    const v1 = v1Policy(), x = applyPlan(r.plan.sum, v1, false), y = applyPlan(r.plan.sum, v1, true);
    assert.deepEqual(mass(x.plan), r.plan.baseline); assert.deepEqual(mass(y.plan), r.plan.candidate);
    assert.deepEqual(y.plan.map(arr => arr.map(a => a.id)), r.plan.candidatePlan);
    console.log('PASS: independent holdout accounting and exact turn policy from frozen continuation values');
  }
}
