import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { compare } from './threshold-opportunity-cost.mjs';
import { collect, screen } from './whole-board-score-gate.mjs';
import { accept } from './midgame-score-confirm.mjs';
import { makeDeepSolver } from './deep-paired-benchmark.mjs';
import { fairRollStream, play, summarize } from './paired-benchmark.mjs';
import { actionId } from './rollout-screen.mjs';

const load = path => JSON.parse(readFileSync(path));
const replicate = process.env.ORACLE_REPLICATION === '1';
const useConfirmationCache = process.env.ORACLE_CONFIRM_CACHE === '1';
const design = { seed: replicate ? 870000 : 860000, games: 1200, block: 150,
  paths: replicate ? 63000000 : 59000000, stride: 2048, selectN: 256,
  tail: 7, cap: 100000, timeoutMs: 12000 };
const signs = xs => [1, 0, -1].map(s => xs.filter(x => Math.sign(x) === s).length);
const routeCounts = play => Object.values(play.deepRoutes).reduce((a, r) =>
  ({ exact: a.exact + r.exact, failed: a.failed + r.stateLimit + r.timeout + r.skipped }),
  { exact: 0, failed: 0 });

function playPair(root, b, commonSolver) {
  const stream = fairRollStream(root.seed);
  const cache = new Map();
  const common = p => {
    const key = JSON.stringify([p.scorecard, p.currentDice, p.rollsRemaining]);
    if (cache.has(key)) return cache.get(key);
    const out = commonSolver(p);
    if (out.status === 'EXACT') cache.set(key, out);
    return out;
  };
  const shared = play(stream, 'v1').trace;
  const control = play(stream, 'exact-tail', shared, design.tail, common);
  let picked = 0;
  const candidate = play(stream, 'exact-tail', shared, design.tail, common, undefined, (position, action) => {
    if (position.turnsRemaining !== root.position.turnsRemaining || position.rollsRemaining !== 0) return null;
    assert.deepEqual(position, root.position);
    assert.equal(actionId(action), root.a.id);
    picked++;
    return b.action;
  });
  assert.equal(picked, 1);
  const t = 28 - root.position.turnsRemaining;
  const before = g => g.trace.slice(0, t).map(roll => roll.map(r => [r.id, r.dice]));
  assert.deepEqual(before(control), before(candidate));
  assert.equal(control.trace[t].at(-1).id, root.a.id);
  assert.equal(candidate.trace[t].at(-1).id, b.id);
  assert.equal(candidate.trace[t].length, control.trace[t].length);
  assert.deepEqual(candidate.trace[t].map(x => x.dice), control.trace[t].map(x => x.dice));
  return { control: control.totalBig, candidate: candidate.totalBig,
    controlRoutes: routeCounts(control), candidateRoutes: routeCounts(candidate) };
}

function block(binary, start) {
  const solver = makeDeepSolver(binary, design.cap, design.timeoutMs);
  return collect('middle', start, design.block, design.seed).flatMap(root => {
    const gate = screen(root);
    if (!gate.selected) return [];
    const b = root.options.find(o => o.id === gate.id);
    const first = design.paths + (root.seed - design.seed) * design.stride;
    // The opt-in only changes how V1 continuation is evaluated; archive schema is identical.
    const guide = useConfirmationCache ? cachedV1Guide(256).guide : undefined;
    const selection = compare({ ...root, b }, first, design.selectN, guide);
    const chosen = accept(selection);
    const result = chosen ? playPair(root, b, solver) : null;
    if (result && process.env.ORACLE_PROGRESS) console.error(root.seed, result.candidate - result.control,
      result.controlRoutes.failed + result.candidateRoutes.failed);
    return [{ seed: root.seed, turns: root.position.turnsRemaining, baseline: root.a.id,
      gate, first, selection, chosen, result }];
  });
}

function estimate(rows) {
  const map = new Map(rows.map(r => [r.seed, r]));
  assert.equal(map.size, rows.length);
  const picks = rows.filter(r => r.chosen);
  for (const r of rows) {
    assert(r.seed >= design.seed && r.seed < design.seed + design.games);
    assert(r.turns >= 12 && r.turns <= 16);
    assert(r.gate.selected && r.gate.margin >= 0.05);
    assert.equal(r.first, design.paths + (r.seed - design.seed) * design.stride);
    assert.equal(r.selection.n, design.selectN);
    assert.equal(r.chosen, accept(r.selection));
    assert.equal(Boolean(r.result), r.chosen);
    if (r.result) {
      const { control, candidate, controlRoutes, candidateRoutes } = r.result;
      assert(Number.isInteger(control) && Number.isInteger(candidate));
      for (const q of [controlRoutes, candidateRoutes]) assert(q.failed >= 0 && q.exact > 0);
    }
  }
  const diffs = Array.from({ length: design.games }, (_, i) => {
    const r = map.get(design.seed + i)?.result;
    return r ? r.candidate - r.control : 0;
  });
  const switchDiffs = picks.map(({ result: r }) => r.candidate - r.control);
  const accounting = picks.reduce((a, { result: r }) => ({
    exact: a.exact + r.controlRoutes.exact + r.candidateRoutes.exact,
    budgetFailures: a.budgetFailures + r.controlRoutes.failed + r.candidateRoutes.failed,
  }), { exact: 0, budgetFailures: 0 });
  return { games: design.games, nominated: rows.length, changed: picks.length,
    full: { ...summarize(diffs), signs: signs(diffs) },
    changedOnly: switchDiffs.length ? { ...summarize(switchDiffs), signs: signs(switchDiffs) } : null,
    accounting };
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--merge') {
  assert.equal(rest.length, design.games / design.block);
  const rows = rest.flatMap(load);
  console.log(JSON.stringify({ design, rows, summary: estimate(rows) }, null, 2));
} else if (mode === '--frozen') {
  const frozen = load(new URL(replicate ? './midgame-confirm-exact-games-replication.json' :
    './midgame-confirm-exact-games-results.json', import.meta.url));
  assert.deepEqual(frozen.design, design); assert.deepEqual(frozen.summary, estimate(frozen.rows));
  const roots = collect('middle', 0, 20, design.seed).map(root => [root, screen(root)]).filter(x => x[1].selected);
  assert.deepEqual(frozen.rows.filter(r => r.seed < design.seed + 20).map(r => [r.seed, r.baseline, r.gate]),
    roots.map(([r, gate]) => [r.seed, r.a.id, gate]));
  console.log('PASS: fixed selection rule, paired prefix alignment and full-game exact-tail accounting');
} else {
  console.log(JSON.stringify(block(mode, Number(rest[0]))));
}
