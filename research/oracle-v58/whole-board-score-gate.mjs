import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { classifyOptions } from './threshold-score-audit.mjs';
import { compare } from './threshold-opportunity-cost.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';

const design = { phases: { early: { seed: 820000, min: 18, max: 22, paths: 41000000 },
  middle: { seed: 830000, min: 12, max: 16, paths: 42000000 } },
  games: 120, pairs: 128, stride: 2048, adaptiveTurns: 2, minMargin: [1, 20] };
const load = path => JSON.parse(readFileSync(path));

export function collect(phase, start, count, base = design.phases[phase].seed) {
  const { min, max } = design.phases[phase];
  const roots = [];
  for (let i = start; i < start + count; i++) {
    const seed = base + i;
    const stream = fairRollStream(seed);
    const opening = { turnsRemaining: 28, rollsRemaining: 2, currentDice: stream[0][0],
      scorecard: Object.fromEntries(CATEGORIES.map(c => [c, Array(4).fill(null)])) };
    let match;
    suffixScore(opening, fastV1Guide(opening), stream, fastV1Guide, (position, action) => {
      if (match || position.rollsRemaining !== 0 || position.turnsRemaining < min ||
          position.turnsRemaining > max || action.type !== 'SCORE_NOW') return;
      const options = classifyOptions(position);
      const a = options.find(o => o.id === actionId(action));
      if (a && options.length >= 2) match = { seed, phase, position, a, options };
    });
    if (match) roots.push(match);
  }
  return roots;
}

export function screen(root) {
  const { actions, denominator } = evaluateFeasibleSchedule({
    ...root.position, adaptiveTurns: design.adaptiveTurns,
  });
  const available = new Set(root.options.map(x => x.id));
  const order = actions.filter(x => available.has(x.id));
  assert.equal(available.size, order.length);
  const a = order.find(x => x.id === root.a.id);
  const b = order.find(x => x.id !== a.id);
  const delta = b.lower - a.lower;
  const [num, den] = design.minMargin.map(BigInt);
  return { id: b.id, margin: Number(delta) / Number(denominator),
    selected: delta * den >= num * denominator };
}

function study(phase, start, count) {
  const { seed, paths } = design.phases[phase];
  return collect(phase, start, count).map(root => {
    assert.equal(actionId(recommend(root.position).actions[0]), root.a.id);
    const gate = screen(root);
    const b = root.options.find(x => x.id === gate.id);
    const first = paths + (root.seed - seed) * design.stride;
    const label = gate.selected ? { first, ...compare({ ...root, b }, first, design.pairs) } : null;
    if (label && process.env.ORACLE_PROGRESS) console.error(phase, root.seed, gate.margin, label.total.mean);
    return { seed: root.seed, phase, turns: root.position.turnsRemaining,
      baseline: root.a.id, gate, label };
  });
}
function summary(rows) {
  return Object.fromEntries(Object.entries(design.phases).map(([phase, { seed, min, max, paths }]) => {
    const group = rows.filter(r => r.phase === phase), labels = group.filter(r => r.label);
    assert.equal(new Set(group.map(r => r.seed)).size, group.length);
    for (const r of group) {
      assert(r.seed >= seed && r.seed < seed + design.games && r.turns >= min && r.turns <= max);
      assert.equal(r.gate.selected, r.gate.margin >= 0.05);
      assert.equal(r.gate.selected, Boolean(r.label));
      if (r.label) {
        const { first, n, sums, total } = r.label;
        assert.equal(first, paths + (r.seed - seed) * design.stride);
        assert.equal(n, design.pairs);
        assert.equal((CATEGORIES.reduce((s, c) => s + sums[c], 0) + sums.bonus) / n, total.mean);
      }
    }
    const labelBySeed = new Map(labels.map(r => [r.seed, r.label.total.mean]));
    return [phase, { games: design.games, eligible: group.length, selected: labels.length,
      signs: [1, 0, -1].map(s => labels.filter(r => Math.sign(r.label.total.mean) === s).length),
      conditional: labels.length ? summarize(labels.map(r => r.label.total.mean)) : null,
      prefix: summarize(Array.from({ length: design.games }, (_, i) => labelBySeed.get(seed + i) ?? 0)) }];
  }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, ...rest] = process.argv.slice(2);
  if (mode === '--merge') {
    const rows = rest.flatMap(load);
    console.log(JSON.stringify({ design, rows, summary: summary(rows) }, null, 2));
  } else if (mode === '--frozen') {
    const data = load(new URL('./whole-board-score-gate-results.json', import.meta.url));
    assert.deepEqual(design, data.design);
    assert.deepEqual(summary(data.rows), data.summary);
    for (const [phase, { seed }] of Object.entries(design.phases)) {
      const roots = collect(phase, 0, 15);
      const check = data.rows.filter(r => r.phase === phase && r.seed < seed + 15);
      assert.deepEqual(check.map(r => [r.seed, r.baseline, r.gate]),
        roots.map(r => [r.seed, r.a.id, screen(r)]));
    }
    console.log('PASS: independent phase cohorts, exact schedule margins, and prefix attribution');
  } else {
    assert(mode in design.phases);
    const [start, count] = rest.map(Number);
    console.log(JSON.stringify(study(mode, start, count)));
  }
}
