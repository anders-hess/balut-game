import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';
import { legalScratchIds, scratch } from './scratch-audit.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const design = { seed: 188000000, games: 256, quota: 24, turns: 12, cap: 1500000,
  timeoutMs: 120000, referenceTimeoutMs: 240000 };
function collect() {
  const prior = file('twelve-turn-holdout-results').design;
  assert(prior.seed + 3 * prior.stride <= design.seed);
  const roots = [];
  let v1FinalScratch = 0, twoScratchAndPositive = 0;
  for (let seed = design.seed; seed < design.seed + design.games; seed++) {
    const stream = fairRollStream(seed);
    const opening = { turnsRemaining: 28, rollsRemaining: 2, currentDice: stream[0][0],
      scorecard: Object.fromEntries(CATEGORIES.map(c => [c, Array(4).fill(null)])) };
    suffixScore(opening, fastV1Guide(opening), stream, fastV1Guide, (position, action) => {
      if (position.turnsRemaining !== design.turns || position.rollsRemaining !== 0 || !scratch(action)) return;
      assert.equal(actionId(recommend(position).actions[0]), actionId(action));
      v1FinalScratch++;
      const zeros = legalScratchIds(position).slice().sort();
      const open = CATEGORIES.filter(cat => position.scorecard[cat].includes(null)).length;
      if (zeros.length < 2 || zeros.length === open) return;
      twoScratchAndPositive++;
      if (roots.length < design.quota) roots.push({ seed, position, v1: actionId(action), zeros });
    });
  }
  assert.equal(roots.length, design.quota);
  return { roots, incidence: { v1FinalScratch, twoScratchAndPositive } };
}
const { roots, incidence } = collect();
const asEntries = actions => Object.entries(actions).map(([id, n]) => [id, BigInt(n)]);
const highest = entries => {
  assert(entries.length);
  const q = entries.map(([, v]) => v).reduce((a, b) => a > b ? a : b);
  return { q, moves: entries.filter(([, v]) => q === v).map(([id]) => id).sort() };
};
function nomination(position, legal) {
  const r = evaluateFeasibleSchedule({ ...position, adaptiveTurns: 2 });
  const a = r.actions.map(({ id, lower }) => [id, lower]);
  const z = highest(a.filter(([id]) => legal.includes(id)));
  const p = highest(a.filter(([id]) => !legal.includes(id)));
  return { lower: Object.fromEntries(a.map(([id, q]) => [id, String(q)])),
    denom: String(r.denominator), scratch: z.moves[0], positive: p.moves[0],
    family: p.q > z.q ? 'positive' : p.q < z.q ? 'scratch' : 'tie' };
}
function inspect({ v1, zeros, nominee, result }) {
  if (!result.actions) {
    assert(['TIMEOUT', 'STATE_LIMIT'].includes(result.status));
    return null;
  }
  assert.equal(result.status, 'SOLVED_INTEGER');
  assert(result.states > 0 && result.states <= design.cap);
  const denominator = BigInt(result.denominator);
  assert.equal(denominator, 7776n ** 33n);
  assert.equal(result.denominator, nominee.denom);
  const entries = asEntries(result.actions);
  assert.deepEqual(entries.filter(([id]) => id.endsWith(':0')).map(([id]) => id).sort(), zeros);
  assert.deepEqual(Object.keys(nominee.lower).sort(), entries.map(([id]) => id).sort());
  assert(entries.every(([id, q]) => BigInt(nominee.lower[id]) <= q));
  const z = highest(entries.filter(([id]) => zeros.includes(id)));
  const p = highest(entries.filter(([id]) => !zeros.includes(id)));
  const v = BigInt(result.actions[v1]), category = z.q - v, crossFamily = p.q - z.q;
  const total = (p.q > z.q ? p.q : z.q) - v;
  assert(category >= 0n && total === category + (crossFamily > 0n ? crossFamily : 0n));
  const positiveNomineeGain = BigInt(result.actions[nominee.positive]) - v;
  const scratchNomineeGain = BigInt(result.actions[nominee.scratch]) - v;
  const bp = q => Number(q) / Number(denominator);
  return { bestScratch: z.moves, bestScore: p.moves, scratchGapBP: bp(category), scoreOverBestScratchBP: bp(crossFamily),
    totalGapBP: bp(total), positiveNomineeGainBP: bp(positiveNomineeGain), scratchNomineeGainBP: bp(scratchNomineeGain),
    positiveNomineeTop: p.moves.includes(nominee.positive), scratchNomineeTop: z.moves.includes(nominee.scratch) };
}
function run(binary, root, timeoutMs) {
  const { actions, denominator, ...meta } = nativeProbe(binary, root.position, design.cap, timeoutMs,
    { maxTurns: design.turns, researchLargeStateCap: true });
  return actions ? { ...meta, denominator: String(denominator),
    actions: Object.fromEntries(Object.entries(actions).map(([id, n]) => [id, String(n)])) } : meta;
}
function report(rows) {
  assert.equal(rows.length, roots.length);
  const labels = [];
  for (const [i, { nominee, result, ...row }] of rows.entries()) {
    assert.deepEqual(row, roots[i]);
    assert.deepEqual(nominee, nomination(row.position, row.zeros));
    const label = inspect({ ...row, nominee, result });
    if (label) labels.push({ seed: row.seed, v1: row.v1, nomineeFamily: nominee.family, ...label });
  }
  return { solved: labels.length, capped: rows.filter(r => r.result.status === 'STATE_LIMIT').length,
    timeout: rows.filter(r => r.result.status === 'TIMEOUT').length,
    betterScratch: labels.filter(l => l.scratchGapBP > 0).length,
    betterScoreThanBestScratch: labels.filter(l => l.scoreOverBestScratchBP > 0).length,
    improvedGlobally: labels.filter(l => l.totalGapBP > 0).length,
    positiveScreen: { triggered: labels.filter(l => l.nomineeFamily === 'positive').length,
      improved: labels.filter(l => l.nomineeFamily === 'positive' && l.positiveNomineeGainBP > 0).length,
      worse: labels.filter(l => l.nomineeFamily === 'positive' && l.positiveNomineeGainBP < 0).length },
    scratchNomination: { improved: labels.filter(l => l.scratchNomineeGainBP > 0).length,
      worse: labels.filter(l => l.scratchNomineeGainBP < 0).length,
      best: labels.filter(l => l.scratchNomineeTop).length }, labels };
}
function frozen() {
  const r = file('twelve-turn-scratch-audit-results');
  assert.deepEqual(r.design, design); assert.deepEqual(r.incidence, incidence);
  assert.deepEqual(r.summary, report(r.rows));
  return r;
}
function references() {
  const r = frozen(), selected = new Set(r.summary.labels.filter(l =>
    l.scratchGapBP > 0 || l.scoreOverBestScratchBP > 0).map(l => l.seed));
  return r.rows.filter(row => selected.has(row.seed));
}
function referenceReport(rows) {
  const expected = references();
  assert.equal(rows.length, expected.length);
  return rows.reduce((checked, { seed, result }, i) => {
    const e = expected[i];
    assert.equal(seed, e.seed); inspect({ ...e, result });
    for (const k of ['status', 'states', 'denominator', 'actions']) assert.deepEqual(result[k], e.result[k]);
    return checked + Object.keys(result.actions).length;
  }, 0);
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--offsets') console.log(roots.map((_, i) => i).join(' '));
else if (mode === '--merge') {
  const rows = rest.map(load);
  console.log(JSON.stringify({ design, incidence, rows, summary: report(rows) }, null, 2));
} else if (mode === '--frozen') {
  frozen();
  console.log('PASS: sample, legal action denominators and exact decomposition of scratch regret');
} else if (mode === '--reference-offsets') console.log(references().map((_, i) => i).join(' '));
else if (mode === '--reference') {
  const root = references()[Number(rest[1])];
  const result = run(rest[0], root, design.referenceTimeoutMs);
  if (process.env.ORACLE_PROGRESS) console.error(root.seed, result.status);
  console.log(JSON.stringify({ seed: root.seed, result }));
} else if (mode === '--reference-merge') {
  const rows = rest.map(load);
  console.log(JSON.stringify({ rows, verifiedActions: referenceReport(rows) }, null, 2));
} else if (mode === '--reference-frozen') {
  const r = file('twelve-turn-scratch-audit-reference-results');
  assert.equal(r.verifiedActions, referenceReport(r.rows));
  console.log('PASS: all scratch improvement labels match fixed-width reference');
} else {
  const root = roots[Number(rest[0])], result = run(mode, root, design.timeoutMs);
  if (process.env.ORACLE_PROGRESS) console.error(root.seed, result.status, result.states);
  console.log(JSON.stringify({ ...root, result, nominee: nomination(root.position, root.zeros) }));
}
