import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { compare } from './threshold-opportunity-cost.mjs';
import { collect, screen } from './whole-board-score-gate.mjs';
import { actionId } from './rollout-screen.mjs';
import { summarize } from './paired-benchmark.mjs';

const load = path => JSON.parse(readFileSync(path));
const source = load(new URL('./whole-board-score-gate-results.json', import.meta.url));
const prior = source.rows.filter(r => r.phase === 'middle' && r.label);
const design = { seed: 840000, games: 360, blockSize: 90, archiveBase: 45000000,
  freshBase: 46000000, stride: 2048, replayN: 1024, freshN: 256 };

function label(root, first, n, decision) {
  assert.equal(actionId(recommend(root.position).actions[0]), root.a.id);
  const challenger = root.options.find(o => o.id === decision.id);
  const effect = compare({ ...root, b: challenger }, first, n);
  const realized = n === design.freshN ? compare({ ...root, b: challenger }, root.seed, 1).total.mean : null;
  if (process.env.ORACLE_PROGRESS) console.error(root.seed, effect.total.mean, realized);
  return { first, ...effect, realized };
}
function replay(indices) {
  const roots = collect('middle', 0, source.design.games);
  return indices.map(i => {
    const row = prior[i], root = roots.find(r => r.seed === row.seed);
    const decision = screen(root);
    assert.deepEqual(decision, row.gate);
    assert.equal(row.baseline, root.a.id);
    return { seed: row.seed, baseline: row.baseline, gate: decision, previous: row.label.total.mean,
      label: label(root, design.archiveBase + i * design.stride, design.replayN, decision) };
  });
}
function holdout(start) {
  return collect('middle', start, design.blockSize, design.seed).map(root => {
    const decision = screen(root);
    return { seed: root.seed, baseline: root.a.id, gate: decision, label: decision.selected
      ? label(root, design.freshBase + (root.seed - design.seed) * design.stride, design.freshN, decision) : null };
  });
}
function check(archive, fresh) {
  assert.deepEqual(archive.map(r => [r.seed, r.baseline, r.gate, r.previous]),
    prior.map(r => [r.seed, r.baseline, r.gate, r.label.total.mean]));
  assert.equal(new Set(fresh.map(r => r.seed)).size, fresh.length);
  for (const [i, row] of archive.entries()) {
    assert.equal(row.label.first, design.archiveBase + i * design.stride);
    assert.equal(row.label.n, design.replayN);
    assert.equal(row.label.realized, null);
  }
  for (const row of fresh) {
    assert(row.seed >= design.seed && row.seed < design.seed + design.games);
    assert.equal(Boolean(row.label), row.gate.selected);
    if (row.label) {
      assert.equal(row.label.first, design.freshBase + (row.seed - design.seed) * design.stride);
      assert.equal(row.label.n, design.freshN);
      assert(Number.isInteger(row.label.realized));
    }
  }
  for (const row of [...archive, ...fresh].filter(r => r.label)) {
    const { sums, n, total } = row.label;
    assert.equal(total.mean, (CATEGORIES.reduce((s, c) => s + sums[c], 0) + sums.bonus) / n);
  }
  const picked = fresh.filter(r => r.label);
  const bySeed = new Map(picked.map(r => [r.seed, r.label]));
  const prefix = Array.from({ length: design.games }, (_, i) => bySeed.get(design.seed + i));
  assert(picked.length > 0);
  return { replay: { count: archive.length, positive: archive.filter(r => r.label.total.mean > 0).length,
    ...summarize(archive.map(r => r.label.total.mean)) },
    fresh: { games: design.games, eligible: fresh.length, selected: picked.length,
      signs: [1, 0, -1].map(s => picked.filter(r => Math.sign(r.label.total.mean) === s).length),
      conditional: summarize(picked.map(r => r.label.total.mean)),
      allPrefixes: summarize(prefix.map(x => x?.total.mean ?? 0)),
      realized: summarize(prefix.map(x => x?.realized ?? 0)),
      realizedSigns: [1, 0, -1].map(s => prefix.filter(x => Math.sign(x?.realized ?? 0) === s).length) } };
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--replay') console.log(JSON.stringify(replay(rest.map(Number))));
else if (mode === '--fresh') console.log(JSON.stringify(holdout(Number(rest[0]))));
else if (mode === '--merge') {
  const archive = rest.slice(0, 2).flatMap(load);
  const fresh = rest.slice(2).flatMap(load);
  console.log(JSON.stringify({ design, archive, fresh, summary: check(archive, fresh) }, null, 2));
} else if (mode === '--frozen') {
  const saved = load(new URL('./midgame-score-gate-holdout-results.json', import.meta.url));
  assert.deepEqual(saved.design, design);
  assert.deepEqual(saved.summary, check(saved.archive, saved.fresh));
  const roots = collect('middle', 0, 12, design.seed);
  const frozen = saved.fresh.filter(r => r.seed < design.seed + 12);
  assert.deepEqual(frozen.map(r => [r.seed, r.baseline, r.gate]),
    roots.map(r => [r.seed, r.a.id, screen(r)]));
  console.log('PASS: unchanged midgame filter, disjoint paths and matched actual-game accounting');
} else assert.fail(mode);
