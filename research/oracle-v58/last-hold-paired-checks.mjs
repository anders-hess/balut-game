import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { DESIGN, makeFrozenHoldPolicy } from './last-hold-paired.mjs';
import { fairRollStream,play } from './paired-benchmark.mjs';
import { actionId,applyScore } from './rollout-screen.mjs';
const stream=fairRollStream(670001), v1=play(stream,'v1'), policy=makeFrozenHoldPolicy();
const common=()=>({status:'SKIPPED'});
const test=play(stream,'exact-tail',v1.trace,7,common,undefined,policy.choose,{lastHold:true});
const switchRow=policy.diagnostic().tests[0], turn=20;
assert(switchRow.switched);
assert.deepEqual(test.trace.slice(0,turn),v1.trace.slice(0,turn));
assert.deepEqual(test.trace[turn][0],v1.trace[turn][0]);
assert.equal(test.trace[turn][1].id,switchRow.nominee);
assert.equal(v1.trace[turn][1].id,switchRow.baseline);
let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,[null,null,null,null]]));
for (const ts of v1.trace.slice(0,turn)){
  const end=ts.at(-1);
  scorecard=applyScore(scorecard,end.dice,end.action);
}
const last=test.trace[turn][2];
assert.equal(last.id,actionId(recommend({scorecard,currentDice:last.dice,rollsRemaining:0,turnsRemaining:8}).actions[0]));
assert.throws(()=>play(stream,'exact-tail',v1.trace,7,common,undefined,policy.choose,{lastHold:true,scratchToPositive:true}));

if (process.argv.includes('--frozen')){
  const {design,pairs,phaseMetrics,comparisons,triggeredGames}=JSON.parse(readFileSync(new URL('./last-hold-paired-results.json',import.meta.url)));
  assert.deepEqual(design,DESIGN);
  assert.deepEqual(pairs.map(r=>r.seed),Array.from({length:DESIGN.games},(_,i)=>DESIGN.seedBase+i));
  assert.deepEqual(phaseMetrics.gate.early,phaseMetrics.tail7.early);
  assert.deepEqual(phaseMetrics.gate.middle,phaseMetrics.tail7.middle);
  for(const p of pairs){
    const ts=p.diagnostic.tests;
    assert.equal(p.diagnostic.eligible,ts.length);
    assert(ts.length<=1);
    if(ts.length){
      const t=ts[0];
      assert.equal(t.turnsRemaining,8);
      assert.equal(t.rollsRemaining,1);
      assert(t.baseline.startsWith('hold:')&&t.nominee.startsWith('hold:'));
      if(t.switched)assert.notEqual(t.baseline,t.nominee);
    }
    if(!ts.some(t=>t.switched)&&!p.jointFailures)assert.equal(p.scores.gate,p.scores.tail7);
    for(const arm of ['v1','tail7','gate'])assert.equal(Object.values(p.byCategory[arm]).reduce((a,b)=>a+b,0),p.scores[arm]);
  }
  const triggered=pairs.filter(r=>r.diagnostic.tests.some(t=>t.switched));
  assert.equal(triggeredGames,triggered.length);
  const c=(v,ps,a,b)=>{
    if(!ps.length)return assert.equal(v,null);
    const ds=ps.map(p=>p.scores[a]-p.scores[b]);
    assert.equal(v.mean,ds.reduce((a,b)=>a+b,0)/ps.length);
    assert.equal(v.wins,ds.filter(d=>d>0).length);
    assert.equal(v.losses,ds.filter(d=>d<0).length);
    assert.equal(v.ties,ds.filter(d=>d===0).length);
  };
  c(comparisons.gate_vs_tail7,pairs,'gate','tail7');
  c(comparisons.gate_vs_v1,pairs,'gate','v1');
  c(comparisons.tail7_vs_v1,pairs,'tail7','v1');
  c(comparisons.triggered_only,triggered,'gate','tail7');
}
console.log('PASS: last-hold divergence, actual V1 score handoff, isolated outcomes and paired accounting');
