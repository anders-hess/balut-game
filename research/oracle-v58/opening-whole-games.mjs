import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calculateScore } from '../../src/logic/scoring.js';
import { DIST } from '../../src/logic/oracle/probabilities.js';
import { makeDeepSolver } from './deep-paired-benchmark.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { compareTotals } from './midgame-confirm-runtime.mjs';
import { accept } from './midgame-score-confirm.mjs';
import { applyReroll, fairRollStream, play, summarize } from './paired-benchmark.mjs';
import { actionId } from './rollout-screen.mjs';
import { classifyOptions } from './threshold-score-audit.mjs';
import { screen } from './whole-board-score-gate.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const { plan } = file('opening-whole-turn-results');
const { frozen } = file('opening-exact-tail-fit-results');
const index = new Map(DIST[5].map(({ values }, i) => [values.join(''), i]));
const design = { seed: 973000, games: 240, block: 30, middleSeed: 156000000,
  stride: 2048, n: 256, middle: [12, 16], tail: 7, cap: 100000, timeoutMs: 12000 };
const names = ['control', 'old', 'direct'];
const policies = { control: plan.baselinePlan, old: plan.candidatePlan, direct: frozen.plan.candidatePlan };
assert.deepEqual(frozen.plan.baseline, plan.baseline);
const empty = Object.fromEntries(CATEGORIES.map(c => [c, Array(4).fill(null)]));

export function findAction(policy, position) {
  const { currentDice, rollsRemaining } = position;
  const j = index.get(currentDice.slice().sort((a, b) => a - b).join(''));
  assert(j !== undefined);
  const id = policy[rollsRemaining][j];
  if (id.startsWith('score:')) {
    const [, category, value] = id.split(':');
    assert(CATEGORIES.includes(category));
    const smallPoints = Number(value);
    assert.equal(smallPoints, calculateScore(category, currentDice) ?? 0);
    return { type: 'SCORE_NOW', category, smallPoints };
  }
  assert(rollsRemaining > 0 && id.startsWith('hold:'));
  const held = [...id.slice(5)].flatMap((n, i) => Array(Number(n)).fill(i + 1));
  assert(held.length < 5);
  return { type: 'REROLL', held };
}
export function opening(policy, stream) {
  let dice = stream[0][0];
  const actions = [];
  for (let step = 0; step < 3; step++) {
    const action = findAction(policy, { currentDice: dice, rollsRemaining: 2 - step });
    const id = actionId(action);
    actions.push(id);
    if (action.type === 'SCORE_NOW') return { actions, id };
    dice = applyReroll(dice, action.held, stream[0][step + 1]);
  }
  assert.fail('opening did not score');
}
function game(seed, solver) {
  const stream = fairRollStream(seed);
  const openings = Object.fromEntries(names.map(name => [name, opening(policies[name], stream)]));
  const baseline = play(stream, 'v1').trace;
  assert.deepEqual(baseline[0].map(x => x.id), openings.control.actions);
  const cache = new Map(), continuations = new Map();
  const common = p => {
    const key = JSON.stringify([p.scorecard, p.currentDice, p.rollsRemaining]);
    if (cache.has(key)) return cache.get(key);
    const out = solver(p);
    if (out.status === 'EXACT') cache.set(key, out);
    return out;
  };
  function arm(name) {
    // All subsequent physical innovations are indexed by turn and step.
    // Different first-turn traces with the same score action give the
    // identical second-turn scorecard and can share the continuation.
    const expected = openings[name];
    if (continuations.has(expected.id)) return { ...continuations.get(expected.id), reused: true };
    let checked = false, picked = null;
    const run = play(stream, 'exact-tail', baseline, design.tail, common, undefined, (position, action) => {
      const t = position.turnsRemaining;
      if (checked || position.rollsRemaining !== 0 || action.type !== 'SCORE_NOW' ||
          t < design.middle[0] || t > design.middle[1]) return null;
      const options = classifyOptions(position);
      const a = options.find(o => o.id === actionId(action));
      if (!a || options.length < 2) return null;
      checked = true;
      const gate = screen({ position, a, options });
      if (!gate.selected) return null;
      const b = options.find(o => o.id === gate.id);
      assert(b);
      const first = design.middleSeed + (seed - design.seed) * design.stride;
      const selection = compareTotals({ position, a, b }, first, design.n, cachedV1Guide().guide);
      if (!accept(selection)) return null;
      picked = { t, before: a.id, after: b.id };
      return b.action;
    }, name === 'control' ? {} : { openingChoice: p => {
      assert.equal(p.turnsRemaining, 28);
      assert.deepEqual(p.scorecard, empty);
      return findAction(policies[name], p);
    } });
    assert.deepEqual(run.trace[0].map(x => x.id), expected.actions);
    const routes = Object.values(run.deepRoutes).reduce((a, x) => ({
      exact: a.exact + x.exact, failed: a.failed + x.stateLimit + x.timeout + x.skipped,
    }), { exact: 0, failed: 0 });
    const result = { points: run.totalBig, picked, routes, reused: false };
    continuations.set(expected.id, result);
    return result;
  }
  return { seed, openings, ...Object.fromEntries(names.map(name => [name, arm(name)])) };
}
function check(rows) {
  assert.equal(rows.length, design.games);
  const accounting = { solves: 0, failures: 0 };
  for (const [i, row] of rows.entries()) {
    assert.equal(row.seed, design.seed + i);
    const byId = new Map();
    for (const name of names) {
      const a = row[name], id = row.openings[name].id;
      assert(Number.isInteger(a.points) && a.routes.exact > 0);
      assert.equal(a.reused, byId.has(id));
      if (a.reused) assert.deepEqual(a, { ...byId.get(id), reused: true });
      else { accounting.solves += a.routes.exact; accounting.failures += a.routes.failed; byId.set(id, a); }
    }
  }
  const compare = (a, b) => {
    const deltas = rows.map(r => r[a].points - r[b].points);
    return { ...summarize(deltas), signs: [1, 0, -1].map(s => deltas.filter(d => Math.sign(d) === s).length),
      firstTurnActionPathChanges: rows.filter(r => r.openings[a].actions.join('|') !== r.openings[b].actions.join('|')).length,
      firstTurnScoreChanges: rows.filter(r => r.openings[a].id !== r.openings[b].id).length };
  };
  return { oldVsControl: compare('old', 'control'), directVsControl: compare('direct', 'control'),
    directVsOld: compare('direct', 'old'), accounting,
    middleChanges: Object.fromEntries(names.map(name => [name, rows.filter(r => r[name].picked).length])) };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, ...rest] = process.argv.slice(2);
  if (mode === '--merge') {
    const rows = rest.flatMap(load);
    console.log('{"design":' + JSON.stringify(design) + ',"rows":[\n' +
      rows.map(row => JSON.stringify(row)).join(',\n') +
      '\n],"summary":' + JSON.stringify(check(rows), null, 2) + '}');
  } else if (mode === '--frozen') {
    const r = file('opening-whole-games-results');
    assert.deepEqual(r.design, design); assert.deepEqual(r.summary, check(r.rows));
    console.log('PASS: matched streams, identical-successor reuse and complete whole games');
  } else {
    const solver = makeDeepSolver(mode, design.cap, design.timeoutMs);
    console.log(JSON.stringify(Array.from({ length: design.block }, (_, j) =>
      game(design.seed + Number(rest[0]) + j, solver))));
  }
}
