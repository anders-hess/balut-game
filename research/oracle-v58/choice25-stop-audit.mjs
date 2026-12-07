import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';

const load = name => JSON.parse(readFileSync(name));
const file = name => load(new URL('./' + name + '.json', import.meta.url));
const design = { turns:[12,13,14], seed:260000000, stride:4096, perTurn:4,
  cap:3000000, timeoutMs:120000, dice:[4,4,5,6,6] };
const v1Held=id=>id.startsWith('hold:');
const prior=file('fourteen-turn-fives-exact-confirm-results').design;
assert(prior.continuationSeed + prior.games*prior.stride <= design.seed);
const { guide } = cachedV1Guide();
function collect(){
  const groups=[];
  for(const [i,turns] of design.turns.entries()){
    const roots=[];
    const start=design.seed+i*design.stride;
    for(let seed=start;seed<start+design.stride && roots.length<design.perTurn;seed++){
      const stream = fairRollStream(seed);
      const opening = { turnsRemaining:28,rollsRemaining:2,currentDice:stream[0][0],
        scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)])) };
      suffixScore(opening,guide(opening),stream,guide,(position,action)=>{
        if(position.turnsRemaining!==turns||position.rollsRemaining!==1||
          !position.scorecard.choice.includes(null)||
          JSON.stringify(position.currentDice.slice().sort())!==JSON.stringify(design.dice))return;
        const v1=actionId(action);
        if(!v1Held(v1))return;
        assert.equal(actionId(recommend(position).actions[0]),v1);
        roots.push({seed,position,v1});
      });
    }
    assert.equal(roots.length,design.perTurn);
    groups.push(...roots);
  }
  return groups;
}
const roots=process.env.ORACLE_CHOICE25_ROOTS?load(process.env.ORACLE_CHOICE25_ROOTS):collect();
assert.equal(new Set(roots.map(r=>r.seed)).size,roots.length);
const opts = { maxTurns:14, researchFrontierStateCap:true };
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
  assert.equal(BigInt(result.denominator), 7776n ** BigInt(3 * (root.position.turnsRemaining - 1) + root.position.rollsRemaining));
  const scores = Object.entries(result.actions).map(([key, n]) => [key, BigInt(n)]);
  const best = scores.map(([, n]) => n).reduce((a, b) => a > b ? a : b);
  const gap = best - BigInt(result.actions[root.v1]);
  assert(gap >= 0n);
  const value = BigInt(result.actions['score:choice:25']);
  const hold = scores.filter(([id])=>v1Held(id)).map(([,n])=>n).reduce((a,b)=>a>b?a:b);
  const bp=n=>Number(n)/Number(result.denominator);
  return { best:scores.filter(([,n])=>n===best).map(([id])=>id).sort(), regretBP:bp(gap),
    choiceMinusV1:bp(value-BigInt(result.actions[root.v1])), choiceMinusBestHold:bp(value-hold),
    choiceOptimal:value===best, choiceAboveHold:value>hold, choiceTiesHold:value===hold };
}
function report(rows){
  assert.equal(rows.length,roots.length);
  const byTurn={},cases=[];
  for(const [i,{result,...row}] of rows.entries()){
    assert.deepEqual(row,roots[i]);
    const g=byTurn[row.position.turnsRemaining]??={positions:0,solved:0,capped:0,timeout:0,choiceOptimal:0,
      choiceOverV1:0,choiceUnderV1:0,choiceOverAllHolds:0};
    g.positions++;
    const ref=inspect(row,result);
    if(!ref){g[result.status==='TIMEOUT'?'timeout':'capped']++;continue;}
    g.solved++;
    g.choiceOptimal+=Number(ref.choiceOptimal);
    g.choiceOverV1+=Number(ref.choiceMinusV1>0);
    g.choiceUnderV1+=Number(ref.choiceMinusV1<0);
    g.choiceOverAllHolds+=Number(ref.choiceAboveHold);
    cases.push({seed:row.seed,turns:row.position.turnsRemaining,v1:row.v1,...ref});
  }
  return {byTurn,cases};
}
function frozen() {
  const r = file('choice25-stop-audit-results');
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
if (mode === '--manifest') console.log(JSON.stringify(roots));
else if (mode === '--offsets') console.log(roots.map((_, i) => i).join(' '));
else if (mode === '--merge') {
  const rows = rest.map(load);
  console.log(JSON.stringify({ design, rows, summary: report(rows) }, null, 2));
} else if (mode === '--frozen') {
  frozen();
  console.log('PASS: fresh Choice 25 stop-vs-hold audit');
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
  const r = file('choice25-stop-audit-reference-results');
  assert.equal(r.timeoutMs, referenceTimeoutMs);
  assert.equal(r.verifiedActions, verifyReference(r.rows));
  console.log('PASS: all solved Choice 25 audit values match fixed-width direct enumeration');
} else {
  const root = roots[Number(rest[0])];
  const result = run(mode, root);
  if (process.env.ORACLE_PROGRESS) console.error(root.seed, root.position.rollsRemaining, result.status, result.states);
  console.log(JSON.stringify({ ...root, result }));
}
