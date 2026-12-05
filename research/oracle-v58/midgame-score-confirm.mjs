import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { compare } from './threshold-opportunity-cost.mjs';
import { collect, screen } from './whole-board-score-gate.mjs';
import { actionId } from './rollout-screen.mjs';
import { summarize } from './paired-benchmark.mjs';

const load = path => JSON.parse(readFileSync(path));
const design = { seed: 850000, games: 600, block: 100, base: 51000000, stride: 2048,
  selectN: 256, evalN: 512, evalOffset: 1024, minimum: 0.05 };
export const accept = ({ total }) => total.mean >= design.minimum && total.approx95 !== null && total.approx95[0] > 0;
const signs = xs => [1, 0, -1].map(s => xs.filter(x => Math.sign(x) === s).length);

function secondStage(start) {
  return collect('middle', start, design.block, design.seed).flatMap(root => {
    const gate = screen(root);
    if (!gate.selected) return [];
    assert.equal(root.a.id, actionId(recommend(root.position).actions[0]));
    const b = root.options.find(o => o.id === gate.id);
    const forced = { ...root, b };
    const first = design.base + (root.seed - design.seed) * design.stride;
    const selection = compare(forced, first, design.selectN);
    const chosen = accept(selection);
    // Evaluate rejected moves too so the arms are compared on the identical
    // held-out sample. The current game's continuation is never used to select.
    const evaluation = compare(forced, first + design.evalOffset, design.evalN);
    const realized = compare(forced, root.seed, 1).total.mean;
    if (process.env.ORACLE_PROGRESS) console.error(root.seed, chosen, selection.total.mean, evaluation.total.mean);
    return [{ seed: root.seed, turns: root.position.turnsRemaining, baseline: root.a.id, gate, first,
      selection, chosen, evaluation, realized }];
  });
}

function estimate(rows) {
  const idx = new Map(rows.map(r => [r.seed, r]));
  assert.equal(idx.size, rows.length);
  for (const r of rows) {
    assert(r.seed >= design.seed && r.seed < design.seed + design.games);
    assert(r.turns >= 12 && r.turns <= 16);
    assert(r.gate.selected && r.gate.margin >= 0.05);
    assert.equal(r.first, design.base + (r.seed - design.seed) * design.stride);
    assert.equal(r.chosen, accept(r.selection));
    assert.equal(r.selection.n, design.selectN); assert.equal(r.evaluation.n, design.evalN);
    assert(Number.isInteger(r.realized));
    for (const x of [r.selection, r.evaluation])
      assert.equal((CATEGORIES.reduce((s, c) => s + x.sums[c], 0) + x.sums.bonus) / x.n, x.total.mean);
  }
  const population = Array.from({ length: design.games }, (_, i) => idx.get(design.seed + i));
  const arm = (chosen) => {
    const switches = rows.filter(chosen);
    const active = population.map(r => r && chosen(r) ? r : null);
    return { switches: switches.length, signs: signs(switches.map(r => r.evaluation.total.mean)),
      conditional: switches.length ? summarize(switches.map(r => r.evaluation.total.mean)) : null,
      prefix: summarize(active.map(r => r?.evaluation.total.mean ?? 0)),
      realized: summarize(active.map(r => r?.realized ?? 0)),
      realizedSigns: signs(active.map(r => r?.realized ?? 0)) };
  };
  return { games: design.games, firstStage: arm(() => true), secondStage: arm(r => r.chosen),
    rejected: arm(r => !r.chosen) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, ...files] = process.argv.slice(2);
  if (mode === '--merge') {
    assert.equal(files.length, design.games / design.block);
    const rows = files.flatMap(load);
    console.log(JSON.stringify({ design, rows, summary: estimate(rows) }, null, 2));
  } else if (mode === '--frozen') {
    const r = load(new URL('./midgame-score-confirm-results.json', import.meta.url));
    assert.deepEqual(r.design, design); assert.deepEqual(estimate(r.rows), r.summary);
    assert.deepEqual(secondStage(0), r.rows.filter(row => row.seed < design.seed + design.block));
    console.log('PASS: frozen policy, disjoint dice and matched full-game accounting');
  } else {
    console.log(JSON.stringify(secondStage(Number(mode))));
  }
}
