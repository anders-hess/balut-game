import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { classifyOptions } from './threshold-score-audit.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { actionId, applyScore, suffixScore } from './rollout-screen.mjs';

const design = { phases: { earlier: { min: 15, max: 20, seed: 770000, paths: 31000000 },
  middle: { min: 11, max: 14, seed: 780000, paths: 31100000 } },
  count: 8, screenN: 64, holdoutN: 512, holdoutOffset: 1024, stride: 2048 };
const load = path => JSON.parse(readFileSync(path));
const score = option => option.action.score;

function direction(first, second) {
  if (first.family === 'bank' && second.family === 'defer' && score(first) < score(second)) return 'moreSmall';
  if (first.family === 'defer' && second.family === 'bank' && score(first) > score(second)) return 'bank';
  return null;
}

function collect(phase) {
  const { min, max, seed: start } = design.phases[phase], rows = [];
  for (let seed = start; seed < start + 3000 && rows.length < design.count; seed++) {
    const stream = fairRollStream(seed);
    const opening = { turnsRemaining: 28, rollsRemaining: 2, currentDice: stream[0][0],
      scorecard: Object.fromEntries(CATEGORIES.map(c => [c, Array(4).fill(null)])) };
    let seen = false;
    suffixScore(opening, fastV1Guide(opening), stream, fastV1Guide, (position, action) => {
      if (seen || position.rollsRemaining !== 0 || position.turnsRemaining < min ||
          position.turnsRemaining > max || action.type !== 'SCORE_NOW') return;
      const options = classifyOptions(position).filter(o => o.action.category !== 'balut');
      const v1 = actionId(action), baseline = options.find(o => o.id === v1);
      if (!baseline) return;
      const challengers = options.filter(o => direction(baseline, o));
      if (!challengers.length) return;
      rows.push({ phase, position, seed, v1, baseline, challengers,
        immediate: direction(baseline, challengers[0]) });
      seen = true;
    });
  }
  assert.equal(rows.length, design.count);
  return rows;
}

export function totalFor(position, action, stream, guide = fastV1Guide) {
  let total;
  const reported = suffixScore(position, action, stream, guide, (p, a) => {
    if (p.turnsRemaining === 1 && a.type === 'SCORE_NOW')
      total = calcTotals(applyScore(p.scorecard, p.currentDice, a));
  });
  assert.equal(reported, total?.totalBig);
  return total;
}

function paired(root, challengers, start, n) {
  const rows = new Map(challengers.map(o => [o.id, { total: [], bonus: [], category: [], small: [] }]));
  for (let i = 0; i < n; i++) {
    const stream = fairRollStream(start + i);
    const a = totalFor(root.position, root.baseline.action, stream);
    for (const o of challengers) {
      const b = totalFor(root.position, o.action, stream);
      const bonus = b.bonus - a.bonus;
      const category = CATEGORIES.reduce((sum, c) => sum + b.categoryBigPoints[c] - a.categoryBigPoints[c], 0);
      const total = b.totalBig - a.totalBig;
      assert.equal(bonus + category, total);
      const r = rows.get(o.id);
      r.total.push(total);
      r.bonus.push(bonus);
      r.category.push(category);
      r.small.push(b.totalSmall - a.totalSmall);
    }
  }
  return challengers.map(({ id }) => ({ id, start, n, ...Object.fromEntries(
    Object.entries(rows.get(id)).map(([key, vals]) => [key, summarize(vals)])) }));
}
function nominated(screen) {
  const top = screen.slice().sort((a, b) => b.total.mean - a.total.mean || a.id.localeCompare(b.id))[0];
  return top.total.mean > 0 ? top.id : null;
}
function checked(rows, phase) {
  const roots = collect(phase);
  assert.equal(rows.length, roots.length);
  for (const [i, row] of rows.entries()) {
    const { screen, nominee, holdout, ...root } = row;
    assert.deepEqual(root, roots[i]);
    assert.deepEqual(screen.map(x => x.id), root.challengers.map(x => x.id));
    assert.equal(nominee, nominated(screen));
    const start = design.phases[phase].paths + i * design.stride;
    assert(screen.every(x => x.start === start && x.n === design.screenN));
    if (holdout) {
      assert.equal(holdout.id, nominee);
      assert.equal(holdout.start, start + design.holdoutOffset);
      assert.equal(holdout.n, design.holdoutN);
    } else assert.equal(nominee, null);
    for (const x of [...screen, ...(holdout ? [holdout] : [])])
      assert.equal(x.total.mean, x.bonus.mean + x.category.mean);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, ...rest] = process.argv.slice(2);
  if (mode === '--merge' || mode === '--frozen') {
    const report = mode === '--merge'
      ? { design, rows: rest.flatMap(load) }
      : load(new URL('./bonus-threshold-tradeoff-results.json', import.meta.url));
    assert.deepEqual(report.design, design);
    assert.equal(report.rows.length, Object.keys(design.phases).length * design.count);
    for (const phase of Object.keys(design.phases)) checked(report.rows.filter(r => r.phase === phase), phase);
    console.log(mode === '--merge' ? JSON.stringify(report, null, 2) :
      'PASS: fresh tradeoff cohort, disjoint holdouts, and exact payoff-component accounting');
  } else {
    assert(mode in design.phases);
    const rows = collect(mode).map((root, i) => {
      assert.equal(actionId(recommend(root.position).actions[0]), root.v1);
      const start = design.phases[mode].paths + i * design.stride;
      const screen = paired(root, root.challengers, start, design.screenN);
      const nominee = nominated(screen);
      const holdout = nominee ? paired(root, root.challengers.filter(o => o.id === nominee),
        start + design.holdoutOffset, design.holdoutN)[0] : null;
      if (process.env.ORACLE_PROGRESS) console.error(mode, root.seed, root.immediate,
        screen.map(s => s.total.mean), holdout?.total.mean);
      return { ...root, screen, nominee, holdout };
    });
    console.log(JSON.stringify(rows));
  }
}
