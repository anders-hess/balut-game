import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calculateScore } from '../../src/logic/scoring.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const design = { turns: 14, seed: 240000000, seedWindow: 2048, perStratum: 8,
  cap: 3000000, timeoutMs: 120000, threshold: 65, highPerSlot: 20 };
const strata = ['tight', 'lessTight'];
const sum = values => values.reduce((a,b) => a+(b ?? 0),0);
function classify(position, action) {
  const { scorecard, currentDice, rollsRemaining } = position;
  if (position.turnsRemaining !== design.turns || rollsRemaining !== 0 ||
      !['score:fives:5','score:fives:10'].includes(action)) return null;
  const slots = scorecard.fives.filter(v=>v === null).length;
  const needed = design.threshold - sum(scorecard.fives);
  const fiveScore = 5 * currentDice.filter(d=>d===5).length;
  const straightScore = calculateScore('straight',currentDice) ?? 0;
  if(slots < 2 || needed <= fiveScore || needed > 25*slots ||
      !scorecard.straight.includes(null) || straightScore) return null;
  const after = needed-fiveScore;
  return { stratum: after > design.highPerSlot*(slots-1) ? 'tight' : 'lessTight',
    slots, needed, fiveScore, after, afterMax:25*(slots-1),
    straightAlive:scorecard.straight.every(v=>v===null||v>0) };
}
function collect() {
  const prior = file('fourteen-turn-holdout-results').design;
  assert(prior.seed + 3*prior.stride <= design.seed);
  const groups = Object.fromEntries(strata.map(key=>[key,{ count:0, roots:[] }]));
  for(let seed=design.seed;seed<design.seed+design.seedWindow;++seed){
    const stream=fairRollStream(seed);
    const opening={turnsRemaining:28, rollsRemaining:2, currentDice:stream[0][0],
      scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]))};
    suffixScore(opening,fastV1Guide(opening),stream,fastV1Guide,(position,action)=>{
      const v1=actionId(action), info=classify(position,v1);
      if(!info)return;
      const g=groups[info.stratum];
      ++g.count;
      if(g.roots.length>=design.perStratum)return;
      assert.equal(actionId(recommend(position).actions[0]),v1);
      g.roots.push({ seed, position, v1, info });
    });
  }
  for(const key of strata)assert.equal(groups[key].roots.length,design.perStratum);
  return { incidence:Object.fromEntries(strata.map(k=>[k,groups[k].count])),
    roots:strata.flatMap(key=>groups[key].roots) };
}
const { roots, incidence } = collect();
assert.equal(new Set(roots.map(r => r.seed)).size, roots.length);
const opts = { maxTurns: design.turns, researchFrontierStateCap: true };
const referenceTimeoutMs = 480000;
function run(binary, root, timeoutMs = design.timeoutMs) {
  const { actions, denominator, ...meta } = nativeProbe(binary, root.position, design.cap, timeoutMs, opts);
  if (!actions) return meta;
  return { ...meta, denominator: String(denominator),
    actions: Object.fromEntries(Object.entries(actions).map(([id, q]) => [id, String(q)])) };
}
function inspect(root, result) {
  if(result.status !== 'TIMEOUT') assert(Number.isSafeInteger(result.peakRSSKiB) && result.peakRSSKiB > 0);
  if (!result.actions) {
    assert(['TIMEOUT', 'STATE_LIMIT'].includes(result.status));
    assert(!result.denominator);
    return null;
  }
  assert.equal(result.status, 'SOLVED_INTEGER');
  assert(result.states > 0 && result.states <= design.cap);
  assert.equal(BigInt(result.denominator), 7776n ** BigInt(3 * (design.turns - 1) + root.position.rollsRemaining));
  const scores=Object.entries(result.actions).map(([id,q])=>[id,BigInt(q)]);
  const best = entries => {
    assert(entries.length);
    const q=entries.reduce((a,[,v])=>v>a?v:a,entries[0][1]);
    return { q, ids:entries.filter(([,v])=>v===q).map(([id])=>id).sort() };
  };
  const zero=best(scores.filter(([id])=>id.endsWith(':0')));
  const positive=best(scores.filter(([id])=>!id.endsWith(':0')));
  const straight=BigInt(result.actions['score:straight:0']), v1=BigInt(result.actions[root.v1]);
  const bp=q=>Number(q)/Number(result.denominator);
  return { bestScratch:zero.ids, bestPositive:positive.ids, bestScratchMinusPositive:bp(zero.q-positive.q),
    scratchMinusV1:bp(zero.q-v1), straightMinusV1:bp(straight-v1),
    straightIsBestScratch:straight===zero.q };
}
function report(rows) {
  assert.equal(rows.length, roots.length);
  const totals=Object.fromEntries(strata.map(k=>[k,{solved:0,capped:0,timeout:0,scratchBetter:0,
    scratchTie:0,positiveBetter:0,straightBeatsV1:0,straightTiesV1:0,straightLosesV1:0}]));
  const cases=[];
  for(const [i,{result,...row}] of rows.entries()){
    assert.deepEqual(row,roots[i]);
    const c=totals[row.info.stratum], exact=inspect(row,result);
    if(!exact){c[result.status==='TIMEOUT'?'timeout':'capped']++;continue;}
    ++c.solved;
    const d=exact.bestScratchMinusPositive, s=exact.straightMinusV1;
    c[d>0?'scratchBetter':d===0?'scratchTie':'positiveBetter']++;
    c[s>0?'straightBeatsV1':s===0?'straightTiesV1':'straightLosesV1']++;
    cases.push({seed:row.seed,info:row.info,...exact});
  }
  return { incidence,totals,cases };
}
function frozen() {
  const r = file('fourteen-turn-fives-audit-results');
  assert.deepEqual(r.design, design); assert.deepEqual(r.summary, report(r.rows));
  return r;
}
function solvedRoots() {
  return frozen().rows.filter(x => x.result.status === 'SOLVED_INTEGER');
}

function verifyReference(rows) {
  const expected = solvedRoots();
  assert.equal(rows.length, expected.length);
  return rows.reduce((checked, { seed, result }, i) => {
    const e = expected[i];
    assert.equal(seed, e.seed);
    assert(inspect(e,result));
    for (const k of ['status', 'states', 'denominator', 'actions']) assert.deepEqual(result[k], e.result[k]);
    return checked + Object.keys(result.actions).length;
  }, 0);
}
const [mode, ...rest] = process.argv.slice(2);
if (mode === '--sample') console.log(JSON.stringify({incidence,roots:roots.map(r=>[r.seed,r.info])}));
else if (mode === '--offsets') console.log(roots.map((_, i) => i).join(' '));
else if (mode === '--merge') {
  const rows = rest.map(load);
  console.log(JSON.stringify({ design, rows, summary: report(rows) }, null, 2));
} else if (mode === '--frozen') {
  frozen();
  console.log('PASS: fresh Fives vs scratch sample, all exact action values classified');
} else if (mode === '--reference-offsets') console.log(solvedRoots().map((_, i) => i).join(' '));
else if (mode === '--reference') {
  const root = solvedRoots()[Number(rest[1])];
  const result = run(rest[0], root, referenceTimeoutMs);
  if (process.env.ORACLE_PROGRESS) console.error(root.seed, result.status, result.solverMs);
  console.log(JSON.stringify({ seed: root.seed, result }));
} else if (mode === '--reference-merge') {
  const rows = rest.map(load);
  console.log(JSON.stringify({ timeoutMs: referenceTimeoutMs, rows, verifiedActions: verifyReference(rows) }, null, 2));
} else if (mode === '--reference-frozen') {
  const r = file('fourteen-turn-fives-audit-reference-results');
  assert.equal(r.timeoutMs, referenceTimeoutMs);
  assert.equal(r.verifiedActions, verifyReference(r.rows));
  console.log('PASS: all solved Fives vs scratch action values match fixed-width direct enumeration');
} else {
  const root = roots[Number(rest[0])];
  const result = run(mode, root);
  if (process.env.ORACLE_PROGRESS) console.error(root.seed, root.position.rollsRemaining, result.status, result.states);
  console.log(JSON.stringify({ ...root, result }));
}
