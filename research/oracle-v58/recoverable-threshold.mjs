import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BIG_POINT_RULES, CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { FOCUS_TURN_DENOMINATOR as D, dedicatedScoreMass } from './action-bellman.mjs';
import { classifyOptions } from './threshold-score-audit.mjs';
import { totalFor } from './bonus-threshold-tradeoff.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';

const design = { seed: 790000, games: 600, minTurns: 15, maxTurns: 20,
  minFocusFraction: [2, 3], maxLabels: 24, paths: 32000000, stride: 2048, pairs: 256 };
const load = path => JSON.parse(readFileSync(path));
const masses = new Map();
function rule(position, baselineId) {
  const options = classifyOptions(position);
  const a = options.find(o => o.id === baselineId);
  if (!a || a.family !== 'bank') return null;
  const c = a.action.category, { type, threshold } = BIG_POINT_RULES[c];
  const row = position.scorecard[c];
  if (type !== 'sum' || row.filter(x => x === null).length !== 1) return null;
  const need = threshold - row.reduce((sum, x) => sum + (x ?? 0), 0);
  assert(need > 0 && a.action.score >= need);
  if (!masses.has(c)) masses.set(c, dedicatedScoreMass(c));
  const mass = masses.get(c).slice(need).reduce((sum, x) => sum + x, 0n);
  const [num, den] = design.minFocusFraction.map(BigInt);
  if (mass * den < D * num) return null;
  const b = options.filter(o => o.family === 'defer' && o.action.category !== 'balut' &&
    o.action.score > a.action.score)
    .sort((x, y) => y.action.score - x.action.score || x.id.localeCompare(y.id))[0];
  return b ? { a, b, need, thresholdCategory: c, focusChance: Number(mass) / Number(D) } : null;
}

export function recoverableRoots(start = design.seed, games = design.games) {
  const results = [];
  for (let seed = start; seed < start + games; seed++) {
    const stream = fairRollStream(seed);
    const opening = { turnsRemaining: 28, rollsRemaining: 2, currentDice: stream[0][0],
      scorecard: Object.fromEntries(CATEGORIES.map(c => [c, Array(4).fill(null)])) };
    let match;
    suffixScore(opening, fastV1Guide(opening), stream, fastV1Guide, (position, action) => {
      if (match || position.rollsRemaining !== 0 || position.turnsRemaining < design.minTurns ||
          position.turnsRemaining > design.maxTurns) return;
      const v1 = actionId(action), proposal = rule(position, v1);
      if (proposal) match = { seed, position, v1, ...proposal };
    });
    if (match) results.push(match);
  }
  return results;
}

function sample(root, index) {
  assert.equal(actionId(recommend(root.position).actions[0]), root.v1);
  const start = design.paths + index * design.stride;
  const total = [], bonus = [], category = [], recovered = [];
  for (let i = 0; i < design.pairs; i++) {
    const stream = fairRollStream(start + i);
    const a = totalFor(root.position, root.a.action, stream);
    const b = totalFor(root.position, root.b.action, stream);
    const t = b.totalBig - a.totalBig, s = b.bonus - a.bonus;
    total.push(t); bonus.push(s); category.push(t - s);
    recovered.push(b.categoryBigPoints[root.thresholdCategory] === BIG_POINT_RULES[root.thresholdCategory].points ? 1 : 0);
  }
  if (process.env.ORACLE_PROGRESS) console.error(root.seed, root.thresholdCategory, root.b.id, summarize(total).mean);
  return { ...root, start, n: design.pairs, total: summarize(total), bonus: summarize(bonus),
    category: summarize(category), recoveryRate: summarize(recovered).mean };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, ...files] = process.argv.slice(2);
  const hits = recoverableRoots();
  assert(hits.length > 0);
  const selected = hits.slice(0, design.maxLabels);
  const meta = { matchedGames: hits.length, games: design.games, labeled: selected.length,
    ids: hits.map(r => [r.seed, r.position.turnsRemaining, r.a.id, r.b.id]) };
  function check(rows) {
    assert.equal(rows.length, selected.length);
    for (const [i, row] of rows.entries()) {
      const { start, n, total, bonus, category, recoveryRate, ...root } = row;
      assert.deepEqual(root, selected[i]);
      assert.equal(start, design.paths + i * design.stride);
      assert.equal(n, design.pairs);
      assert.equal(total.mean, bonus.mean + category.mean);
      assert(recoveryRate >= 0 && recoveryRate <= 1);
    }
    return { byRoot: summarize(rows.map(r => r.total.mean)),
      positive: rows.filter(r => r.total.mean > 0).length,
      negative: rows.filter(r => r.total.mean < 0).length,
      positiveIntervals: rows.filter(r => r.total.approx95?.[0] > 0).length,
      negativeIntervals: rows.filter(r => r.total.approx95?.[1] < 0).length };
  }
  if (mode === '--frozen') {
    const frozen = load(new URL('./recoverable-threshold-results.json', import.meta.url));
    assert.deepEqual(frozen.design, design); assert.deepEqual(frozen.meta, meta);
    assert.deepEqual(frozen.summary, check(frozen.rows));
    console.log('PASS: match incidence, immutable paired streams, and payoff accounting');
  } else if (mode === '--merge') {
    const rows = files.flatMap(load).sort((a, b) => a.seed - b.seed);
    console.log(JSON.stringify({ design, meta, rows, summary: check(rows) }, null, 2));
  } else {
    assert(['even', 'odd'].includes(mode));
    const rows = selected.map((root, index) => ({ root, index })).filter(x => x.index % 2 === (mode === 'odd' ? 1 : 0))
      .map(x => sample(x.root, x.index));
    console.log(JSON.stringify(rows));
  }
}
