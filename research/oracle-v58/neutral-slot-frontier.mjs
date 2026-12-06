import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nativeProbe } from './native-tail-probe.mjs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const prior = file('twelve-turn-frontier-results');
const retry = file('twelve-turn-frontier-retry-results');
const design = { cap: 500000, timeoutMs: 60000, turns: 12 };
const savedReference = new Map(retry.rows.filter(r => r.result.actions)
  .map(r => [r.seed + ':' + r.rollsRemaining, r.result]));
// Mixed live and inert rewards with global bonus permanently below 300,
// plus a live Choice threshold and Balut. These are arithmetic fixtures,
// kept separate from coverage on actual V1 cards.
const scorecard = { fours: [0, 0, 0, null], fives: [0, 0, 0, null],
  sixes: [0, 0, 0, null], straight: [0, 0, 0, null], fullHouse: [0, 0, 0, null],
  choice: [25, 25, 25, null], balut: [0, 0, 0, null] };
const fixtures = [0, 1, 2].map(rollsRemaining => ({
  position: { scorecard, currentDice: [1, 1, 1, 1, 1], rollsRemaining, turnsRemaining: 7 },
}));
const roots = prior.rows;
function packed(binary, { position, v1 }) {
  const { actions, denominator, ...meta } = nativeProbe(binary, position, design.cap, design.timeoutMs,
    { maxTurns: design.turns });
  if (!actions) return meta;
  const best = Object.values(actions).reduce((a, b) => a > b ? a : b);
  return { ...meta, denominator: String(denominator),
    actions: Object.fromEntries(Object.entries(actions).map(([id, q]) => [id, String(q)])),
    best: Object.keys(actions).filter(id => actions[id] === best).sort(),
    ...(v1 ? { regretBP: Number(best - actions[v1]) / Number(denominator) } : {}) };
}
function equalQ(a, b) {
  for (const k of ['denominator', 'actions', 'best', 'regretBP']) assert.deepEqual(a[k], b[k]);
  return Object.keys(a.actions).length;
}
function report(rows, tests) {
  assert.equal(rows.length, roots.length);
  assert.equal(tests.length, fixtures.length);
  let liveParityActions = 0, statesBefore = 0, statesAfter = 0, msBefore = 0, msAfter = 0, newSolves = 0;
  let fixtureParityActions = 0;
  for (const [i, row] of tests.entries()) {
    assert.equal(row.rollsRemaining, fixtures[i].position.rollsRemaining);
    assert.equal(row.a.status, 'SOLVED_INTEGER');
    assert.equal(row.b.status, 'SOLVED_INTEGER');
    const n = equalQ(row.a, row.b);
    fixtureParityActions += n;
    // The compressed move must not leak into exported root action IDs.
    assert.equal(Object.keys(row.b.actions).filter(k => k.startsWith('score:')).length, 7);
    assert(row.b.states < row.a.states);
  }
  for (const [i, row] of rows.entries()) {
    const root = roots[i], { seed, rollsRemaining, a, b } = row;
    assert.equal(seed, root.seed);
    assert.equal(rollsRemaining, root.position.rollsRemaining);
    const archived = root.result.actions ? root.result : savedReference.get(seed + ':' + rollsRemaining);
    if (a.actions && root.result.actions) equalQ(a, root.result);
    if (a.actions && b.actions) {
      liveParityActions += equalQ(a, b);
      assert(b.states <= a.states);
      statesBefore += a.states;
      statesAfter += b.states;
      msBefore += a.solverMs;
      msAfter += b.solverMs;
    }
    if (b.actions && !a.actions) {
      newSolves++;
      if (archived) liveParityActions += equalQ(archived, b);
    }
    if (a.actions && !b.actions) assert.equal(b.status, 'TIMEOUT');
  }
  return { fixtureParityActions, liveParityActions, statesBefore, statesAfter, msBefore, msAfter, newSolves,
    solvedBefore: rows.filter(r => r.a.actions).length, solvedAfter: rows.filter(r => r.b.actions).length,
    stages: Object.fromEntries([0, 1, 2].map(r => [r, {
      before: rows.filter(x => x.rollsRemaining === r && x.a.actions).length,
      after: rows.filter(x => x.rollsRemaining === r && x.b.actions).length,
    }])) };
}
const incidence = { seed: 180000000, games: 256, horizons: [7, 9, 12], exactPerHorizon: 4 };
function laterSample() {
  const max = [20, 25, 30, 20, 30, 30, 50], threshold = [52, 65, 78, null, null, 100, null];
  const slots = ({ scorecard }) => {
    const { totalSmall, categoryTotals } = calcTotals(scorecard);
    const open = CATEGORIES.map(k => scorecard[k].filter(v => v === null).length);
    const next = [300, 350, 400, 450].find(t => t > totalSmall) ?? (50 * (Math.floor(totalSmall / 50) + 1));
    if (totalSmall + open.reduce((s, n, i) => s + n * max[i], 0) >= next) return 0;
    return open.reduce((count, n, i) => {
      if (!n || i === 6) return count;
      const k = CATEGORIES[i], sum = categoryTotals[k], t = threshold[i];
      const inert = t === null ? scorecard[k].includes(0) : sum >= t || sum + max[i] * n < t;
      return count + Number(inert);
    }, 0); // number of distinct categories, not slots
  };
  const phases = Object.fromEntries(incidence.horizons.map(n => [n, { total: 0, multiNeutral: 0, roots: [] }]));
  for (let seed = incidence.seed; seed < incidence.seed + incidence.games; seed++) {
    const stream = fairRollStream(seed);
    const opening = { turnsRemaining: 28, rollsRemaining: 2, currentDice: stream[0][0],
      scorecard: Object.fromEntries(CATEGORIES.map(c => [c, Array(4).fill(null)])) };
    suffixScore(opening, fastV1Guide(opening), stream, fastV1Guide, (position, action) => {
      const row = phases[position.turnsRemaining];
      if (!row || position.rollsRemaining !== 2) return;
      row.total++;
      const neutralCategories = slots(position);
      if (neutralCategories < 2) return;
      row.multiNeutral++;
      if (row.roots.length < incidence.exactPerHorizon) row.roots.push({ seed, position, neutralCategories, v1: actionId(action) });
    });
  }
  for (const x of Object.values(phases)) assert.equal(x.total, incidence.games);
  return phases;
}
function laterReport(sample, res) {
  return Object.fromEntries(Object.entries(sample).map(([turns, { roots, ...counts }]) => {
    const rows = res[turns];
    assert.equal(rows.length, roots.length);
    let actions = 0, statesBefore = 0, statesAfter = 0;
    for (const [i, x] of rows.entries()) {
      const { a, b, ...root } = x;
      assert.deepEqual(root, roots[i]);
      if (a.actions && b.actions) {
        actions += equalQ(a, b); assert(b.states <= a.states);
        statesBefore += a.states; statesAfter += b.states;
      }
    }
    return [turns, { ...counts, paired: rows.length, actions, statesBefore, statesAfter }];
  }));
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--merge') {
  const [fixturesPath, ...paths] = rest;
  const tests = load(fixturesPath), rows = paths.flatMap(load);
  console.log(JSON.stringify({ design, rows, tests, summary: report(rows, tests) }, null, 2));
} else if (mode === '--frozen') {
  const r = file('neutral-slot-frontier-results');
  assert.deepEqual(r.design, design); assert.deepEqual(r.summary, report(r.rows, r.tests));
  console.log('PASS: full action parity and neutral capacity coverage');
} else if (mode === '--late' || mode === '--late-frozen') {
  const sample = laterSample();
  if (mode === '--late-frozen') {
    const r = file('neutral-slot-late-results');
    assert.deepEqual(r.incidence, incidence);
    assert.deepEqual(r.summary, laterReport(sample, r.rows));
    console.log('PASS: V1 incidence and selected real-board exact parity');
  } else {
    const rows = Object.fromEntries(Object.entries(sample).map(([turns, { roots }]) =>
      [turns, roots.map(root => ({ ...root, a: packed(rest[0], root), b: packed(rest[1], root) }))]));
    console.log(JSON.stringify({ incidence, rows, summary: laterReport(sample, rows) }, null, 2));
  }
} else if (mode === '--fixtures') {
  console.log(JSON.stringify(fixtures.map(root => ({ rollsRemaining: root.position.rollsRemaining,
    a: packed(rest[0], root), b: packed(rest[1], root) }))));
} else {
  const [other, off] = rest;
  const base = Number(off);
  console.log(JSON.stringify(roots.slice(base, base + 3).map((root, j) => {
    const i = base + j;
    const run = bin => packed(bin, root);
    const [a, b] = i % 2 ? (() => { const b = run(other); return [run(mode), b]; })() :
      [run(mode), run(other)];
    if (process.env.ORACLE_PROGRESS) console.error(root.seed, root.position.rollsRemaining, a.status, b.status, b.states);
    return { seed: root.seed, rollsRemaining: root.position.rollsRemaining, a, b };
  })));
}
