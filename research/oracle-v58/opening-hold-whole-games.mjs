import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDeepSolver } from './deep-paired-benchmark.mjs';
import { opening, findAction } from './opening-whole-games.mjs';
import { openingRerollDesign } from './opening-whole-turn.mjs';
import { fairRollStream, play, summarize } from './paired-benchmark.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const { plan } = file('opening-whole-turn-results');
const prior = file('opening-hold-replication-results');
const design = { seed: 172000000, games: 512, block: 64, tail: 7, cap: 100000, timeoutMs: 12000 };
assert(prior.design.seed + prior.design.n <= design.seed);
const { mass, plans } = openingRerollDesign(plan.sum);
assert.deepEqual(mass, prior.mass);
assert.deepEqual(plans.baseline, plan.baselinePlan);
for (const [layer, actions] of plans.baseline.entries()) {
  for (const [i, id] of actions.entries()) {
    if (id.startsWith('score:')) assert.equal(plans.hold[layer][i], id);
    else assert.match(plans.hold[layer][i], /^hold:/);
  }
}
function game(seed, solver) {
  const stream = fairRollStream(seed);
  const control = opening(plans.baseline, stream);
  const hold = opening(plans.hold, stream);
  const baseline = play(stream, 'v1').trace;
  assert.deepEqual(baseline[0].map(x => x.id), control.actions);
  const cache = new Map();
  const common = p => {
    const key = JSON.stringify([p.scorecard, p.currentDice, p.rollsRemaining]);
    if (!cache.has(key)) cache.set(key, solver(p));
    return cache.get(key);
  };
  function arm(exp, openingChoice) {
    const run = play(stream, 'exact-tail', baseline, design.tail, common, undefined,
      undefined, { openingChoice });
    assert.deepEqual(run.trace[0].map(x => x.id), exp.actions);
    const exact = Object.values(run.deepRoutes).reduce((s, r) => {
      assert.equal(r.stateLimit + r.timeout + r.skipped, 0);
      return s + r.exact;
    }, 0);
    assert(exact > 0);
    return { points: run.totalBig, exact };
  }
  const a = arm(control);
  const reused = control.id === hold.id;
  const b = reused ? a : arm(hold, p => findAction(plans.hold, p));
  return { seed, control, hold, a, b, reused, distinctDeepCalls: cache.size };
}
function check(rows) {
  assert.equal(rows.length, design.games);
  let routes = 0, distinctDeepCalls = 0, actionChanges = 0, scoreChanges = 0;
  const deltas = rows.map((r, i) => {
    assert.equal(r.seed, design.seed + i);
    for (const x of [r.control, r.hold]) {
      assert.equal(x.actions.at(-1), x.id);
      assert.match(x.id, /^score:/);
      assert(x.actions.slice(0, -1).every(a => a.startsWith('hold:')));
    }
    const changeAt = r.control.actions.findIndex((a, j) => a !== r.hold.actions[j]);
    if (changeAt >= 0) {
      // Both policies saw the same dice up to the first divergence.
      assert(r.control.actions[changeAt]?.startsWith('hold:') && r.hold.actions[changeAt]?.startsWith('hold:'));
      actionChanges++;
    } else assert.deepEqual(r.hold.actions, r.control.actions);
    assert.equal(r.reused, r.control.id === r.hold.id);
    for (const a of [r.a, r.b]) assert(Number.isInteger(a.points) && Number.isInteger(a.exact) && a.exact > 0);
    if (r.reused) assert.deepEqual(r.a, r.b);
    else scoreChanges++;
    const count = r.a.exact + (r.reused ? 0 : r.b.exact);
    assert(r.distinctDeepCalls >= r.a.exact && r.distinctDeepCalls <= count);
    routes += count; distinctDeepCalls += r.distinctDeepCalls;
    return r.b.points - r.a.points;
  });
  return { ...summarize(deltas), signs: [1, 0, -1].map(s => deltas.filter(v => Math.sign(v) === s).length),
    actionChanges, scoreChanges, routes, distinctDeepCalls };
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--offsets') {
  assert.equal(design.games % design.block, 0);
  console.log(Array.from({ length: design.games / design.block }, (_, i) => i * design.block).join(' '));
} else if (mode === '--merge') {
  const rows = rest.flatMap(load);
  console.log('{"design":' + JSON.stringify(design) + ',"rows":[\n' + rows.map(row => JSON.stringify(row)).join(',\n') +
    '\n],"summary":' + JSON.stringify(check(rows), null, 2) + '}');
} else if (mode === '--frozen') {
  const r = file('opening-hold-whole-games-results');
  assert.deepEqual(r.design, design); assert.deepEqual(r.summary, check(r.rows));
  console.log('PASS: frozen hold-only whole-game pairs and exact-tail accounting');
} else {
  assert(mode && rest.length === 1);
  const solver = makeDeepSolver(mode, design.cap, design.timeoutMs);
  console.log(JSON.stringify(Array.from({ length: design.block }, (_, j) =>
    game(design.seed + Number(rest[0]) + j, solver))));
}
