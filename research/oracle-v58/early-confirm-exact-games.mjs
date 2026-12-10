import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDeepSolver } from './deep-paired-benchmark.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { compareTotals } from './midgame-confirm-runtime.mjs';
import { accept } from './midgame-score-confirm.mjs';
import { fairRollStream, play, summarize } from './paired-benchmark.mjs';
import { actionId } from './rollout-screen.mjs';
import { classifyOptions } from './threshold-score-audit.mjs';
import { collect, screen } from './whole-board-score-gate.mjs';

const replicate = process.env.ORACLE_EARLY_REPLICATION === '1';
const large = process.env.ORACLE_EARLY_LARGE === '1';
assert(!(replicate && large));
const design = { seed: large ? 950000 : replicate ? 920000 : 910000,
  games: large ? 2400 : 600, block: large ? 300 : 75,
  earlyPaths: large ? 101000000 : replicate ? 83000000 : 71000000,
  middlePaths: large ? 107000000 : replicate ? 87000000 : 75000000,
  stride: 2048, n: 256, early: [18, 22], middle: [12, 16], tail: 7, cap: 100000, timeoutMs: 12000 };
assert(design.earlyPaths + design.games * design.stride <= design.middlePaths);
const inRange = (x, [lo, hi]) => x >= lo && x <= hi;
const signs = xs => [1, 0, -1].map(s => xs.filter(x => Math.sign(x) === s).length);

function nomination(root, paths) {
  const gate = screen(root);
  if (!gate.selected) return null;
  const b = root.options.find(o => o.id === gate.id);
  assert(b);
  const first = paths + (root.seed - design.seed) * design.stride;
  const selection = compareTotals({ ...root, b }, first, design.n, cachedV1Guide().guide);
  return { b, summary: { baseline: root.a.id, gate, first, selection, chosen: accept(selection) } };
}

function playPair(root, b, solver) {
  const stream = fairRollStream(root.seed);
  const baseline = play(stream, 'v1').trace;
  const cache = new Map();
  const common = p => {
    const key = JSON.stringify([p.scorecard, p.currentDice, p.rollsRemaining]);
    if (cache.has(key)) return cache.get(key);
    const out = solver(p);
    if (out.status === 'EXACT') cache.set(key, out);
    return out;
  };
  function arm(useEarly) {
    let checked = false, middle = null, forced = 0;
    const run = play(stream, 'exact-tail', baseline, design.tail, common, undefined, (position, action) => {
      if (position.rollsRemaining !== 0 || action.type !== 'SCORE_NOW') return null;
      const t = position.turnsRemaining;
      if (useEarly && t === root.position.turnsRemaining) {
        assert(inRange(t, design.early));
        assert.deepEqual(position, root.position);
        assert.equal(actionId(action), root.a.id);
        forced++;
        return b.action;
      }
      if (!inRange(t, design.middle) || checked) return null;
      const options = classifyOptions(position);
      const a = options.find(o => o.id === actionId(action));
      if (!a || options.length < 2) return null;
      checked = true;
      const n = nomination({ seed: root.seed, position, a, options }, design.middlePaths);
      if (n) middle = { turns: t, ...n.summary };
      return n?.summary.chosen ? n.b.action : null;
    }, { earlyScore: useEarly });
    assert.equal(forced, Number(useEarly));
    const routes = Object.values(run.deepRoutes).reduce((acc, r) => ({
      exact: acc.exact + r.exact,
      failed: acc.failed + r.failed + r.stateLimit + r.timeout + r.skipped,
    }), { exact: 0, failed: 0 });
    return { trace: run.trace, result: { points: run.totalBig, routes, middle } };
  }
  const control = arm(false), candidate = arm(true);
  const t = 28 - root.position.turnsRemaining;
  const prefix = g => g.trace.slice(0, t).map(roll => roll.map(r => [r.id, r.dice]));
  assert.deepEqual(prefix(control), prefix(candidate));
  assert.deepEqual(control.trace[t].map(x => x.dice), candidate.trace[t].map(x => x.dice));
  assert.equal(control.trace[t].at(-1).id, root.a.id);
  assert.equal(candidate.trace[t].at(-1).id, b.id);
  return { control: control.result, candidate: candidate.result };
}

function run(binary, start) {
  const solver = makeDeepSolver(binary, design.cap, design.timeoutMs);
  const roots = collect('early', start, design.block, design.seed);
  return { eligible: roots.length, nominees: roots.flatMap(root => {
    const early = nomination(root, design.earlyPaths);
    if (!early) return [];
    const result = early.summary.chosen ? playPair(root, early.b, solver) : null;
    return [{ seed: root.seed, turns: root.position.turnsRemaining, ...early.summary, result }];
  }) };
}

function merge(blocks) {
  assert.equal(blocks.length, design.games / design.block);
  const rows = blocks.flatMap(b => b.nominees), seen = new Map();
  const counts = { exact: 0, budgetFailures: 0, middleControl: 0, middleCandidate: 0 };
  for (const row of rows) {
    assert(!seen.has(row.seed) && inRange(row.seed, [design.seed, design.seed + design.games - 1]));
    assert(inRange(row.turns, design.early));
    assert(row.gate.selected && row.gate.margin >= 0.05);
    assert.equal(row.first, design.earlyPaths + (row.seed - design.seed) * design.stride);
    assert.equal(row.selection.n, design.n);
    assert.equal(row.chosen, accept(row.selection));
    assert.equal(Boolean(row.result), row.chosen);
    seen.set(row.seed, row.result ? row.result.candidate.points - row.result.control.points : 0);
    if (!row.result) continue;
    for (const arm of ['control', 'candidate']) {
      const { points, routes, middle } = row.result[arm];
      assert(Number.isInteger(points) && routes.exact > 0 && routes.failed >= 0);
      if (middle) {
        assert(inRange(middle.turns, design.middle));
        assert.equal(middle.first, design.middlePaths + (row.seed - design.seed) * design.stride);
        assert.equal(middle.selection.n, design.n);
        assert.equal(middle.chosen, accept(middle.selection));
      }
      if (middle?.chosen) counts['middle' + (arm === 'control' ? 'Control' : 'Candidate')]++;
      counts.exact += routes.exact;
      counts.budgetFailures += routes.failed;
    }
  }
  const values = Array.from({ length: design.games }, (_, i) => seen.get(design.seed + i) ?? 0);
  const selected = rows.filter(r => r.chosen).map(r => seen.get(r.seed));
  return { design, rows, summary: {
    games: design.games, eligible: blocks.reduce((s, b) => s + b.eligible, 0),
    nominations: rows.length, changes: selected.length,
    full: { ...summarize(values), signs: signs(values) },
    changedOnly: selected.length ? { ...summarize(selected), signs: signs(selected) } : null,
    accounting: counts,
  } };
}

const [mode, ...rest] = process.argv.slice(2);
console.log(JSON.stringify(mode === '--merge' ?
  merge(rest.map(name => JSON.parse(readFileSync(name)))) :
  run(mode, Number(rest[0])), null, 2));
