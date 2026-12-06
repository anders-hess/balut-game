import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';
import { legalScratchIds } from './scratch-audit.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const design = { seed: 192000000, games: 1024, perStratum: 16, turns: 12, cap: 1500000, timeoutMs: 120000 };
const base = 'score:straight:0', alternative = 'score:balut:0';
export const selective = p => !p.scorecard.straight.includes(0) && p.scorecard.balut.filter(n => n === null).length >= 3;
function collect() {
  const prior = file('twelve-turn-scratch-audit-results').design;
  assert(prior.seed + prior.games <= design.seed);
  const groups = { selective: [], other: [] };
  const incidence = { straight: 0, balutLegal: 0, selective: 0, other: 0 };
  for (let seed = design.seed; seed < design.seed + design.games; seed++) {
    const stream = fairRollStream(seed);
    const opening = { turnsRemaining: 28, rollsRemaining: 2, currentDice: stream[0][0],
      scorecard: Object.fromEntries(CATEGORIES.map(c => [c, Array(4).fill(null)])) };
    suffixScore(opening, fastV1Guide(opening), stream, fastV1Guide, (position, action) => {
      if (position.turnsRemaining !== design.turns || position.rollsRemaining !== 0 || actionId(action) !== base) return;
      incidence.straight++;
      if (!legalScratchIds(position).includes(alternative)) return;
      incidence.balutLegal++;
      const stratum = selective(position) ? 'selective' : 'other';
      incidence[stratum]++;
      if (groups[stratum].length < design.perStratum) {
        assert.equal(actionId(recommend(position).actions[0]), base);
        groups[stratum].push({ seed, position, stratum });
      }
    });
  }
  for (const roots of Object.values(groups)) assert.equal(roots.length, design.perStratum);
  return { roots: [...groups.selective, ...groups.other], incidence };
}
let roots, incidence;
function inspect({ result }) {
  if (!result.actions) {
    assert(['TIMEOUT', 'STATE_LIMIT'].includes(result.status));
    return null;
  }
  assert.equal(result.status, 'SOLVED_INTEGER');
  assert(result.states > 0 && result.states <= design.cap);
  const den = BigInt(result.denominator);
  assert.equal(den, 7776n ** 33n);
  const entries = Object.entries(result.actions).map(([k, n]) => [k, BigInt(n)]);
  const z = entries.filter(([k]) => k.endsWith(':0')).map(([, n]) => n).reduce((a,b) => a > b ? a : b);
  const top = entries.map(([, n]) => n).reduce((a,b) => a > b ? a : b);
  const b = BigInt(result.actions[base]), a = BigInt(result.actions[alternative]);
  const gain = Number(a - b) / Number(den);
  return { gain, sign: a > b ? 1 : a < b ? -1 : 0, v1BestScratch: b === z,
    balutBestScratch: a === z, v1BestOverall: b === top, balutBestOverall: a === top };
}
function report(rows) {
  assert.equal(rows.length, roots.length);
  const strata = {};
  for (const [i, { result, ...row }] of rows.entries()) {
    assert.deepEqual(row, roots[i]);
    const g = strata[row.stratum] ??= { n: 0, capped: 0, timeout: 0, gains: [], sign: [0, 0, 0],
      balutBestScratch: 0, balutBestOverall: 0, v1BestScratch: 0, v1BestOverall: 0 };
    g.n++;
    const x = inspect({ result });
    if (!x) {
      if (result.status === 'TIMEOUT') g.timeout++;
      else g.capped++;
      continue;
    }
    g.gains.push(x.gain);
    g.sign[1 - x.sign]++;
    for (const k of ['balutBestScratch', 'balutBestOverall', 'v1BestScratch', 'v1BestOverall']) g[k] += Number(x[k]);
  }
  return Object.fromEntries(Object.entries(strata).map(([key,{ gains, ...s }]) => [key, { ...s,
    solved: gains.length, mean: gains.length ? gains.reduce((a,b)=>a+b,0)/gains.length : null,
    min: gains.length ? Math.min(...gains) : null, max: gains.length ? Math.max(...gains) : null }]));
}
function validated() {
  const r = file('twelve-turn-straight-scratch-results');
  assert.deepEqual(r.design, design); assert.deepEqual(r.incidence, incidence);
  assert.deepEqual(r.summary, report(r.rows));
  return r;
}
function paritySample() {
  const resolved = validated().rows.filter(row => row.result.actions).map(row => ({ row, ...inspect(row) }));
  const ordered = stratum => resolved.filter(x => x.row.stratum === stratum).sort((a,b) => a.gain - b.gain);
  const a = ordered('selective'), b = ordered('other');
  return [a[0], a.at(-1), b[0]].map(x => x.row);
}
function parityReport(rows) {
  const expected = paritySample();
  assert.equal(rows.length, expected.length);
  return rows.reduce((checked, { seed, result }, i) => {
    const e = expected[i];
    assert.equal(seed, e.seed); inspect({ result });
    for (const k of ['status', 'states', 'denominator', 'actions']) assert.deepEqual(result[k], e.result[k]);
    return checked + Object.keys(result.actions).length;
  }, 0);
}
function solve(binary, root, timeoutMs) {
  const { actions, denominator, ...meta } = nativeProbe(binary, root.position, design.cap, timeoutMs,
    { maxTurns: design.turns, researchLargeStateCap: true });
  return actions ? { ...meta, denominator: String(denominator),
    actions: Object.fromEntries(Object.entries(actions).map(([id, n]) => [id, String(n)])) } : meta;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { roots: chosen, incidence: observed } = process.env.ORACLE_STRAIGHT_MANIFEST ?
  load(process.env.ORACLE_STRAIGHT_MANIFEST) : collect();
  roots = chosen; incidence = observed;
  const [mode, ...rest] = process.argv.slice(2);
  if (mode === '--manifest') console.log(JSON.stringify({ roots, incidence }));
  else if (mode === '--offsets') console.log(roots.map((_, i) => i).join(' '));
  else if (mode === '--merge') {
    const rows = rest.map(load);
    console.log(JSON.stringify({ design, incidence, rows, summary: report(rows) }, null, 2));
  } else if (mode === '--frozen') {
    validated();
    console.log('PASS: independent incidence, frozen strata and exact Straight-to-Balut comparisons');
  } else if (mode === '--reference') {
    const rows = paritySample().map(root => ({ seed: root.seed, result: solve(rest[0], root, 240000) }));
    console.log(JSON.stringify({ rows, verifiedActions: parityReport(rows) }, null, 2));
  } else if (mode === '--reference-frozen') {
    const r = file('twelve-turn-straight-scratch-reference-results');
    assert.equal(r.verifiedActions, parityReport(r.rows));
    console.log('PASS: fixed-width reference matches both selective extremes and the largest broad-rule loss');
  } else {
    const root = roots[Number(rest[0])], result = solve(mode, root, design.timeoutMs);
    if (process.env.ORACLE_PROGRESS) console.error(root.seed, root.stratum, result.status, inspect({ result })?.gain);
    console.log(JSON.stringify({ ...root, result }));
  }
}
