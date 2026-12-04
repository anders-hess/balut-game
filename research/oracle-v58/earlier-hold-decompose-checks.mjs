import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { decomposedHold,DESIGN } from './earlier-hold-decompose.mjs';
const load=f=>JSON.parse(readFileSync(new URL(f,import.meta.url)));
const prior=load('./earlier-last-hold-results.json').rows.filter(x=>x.switched&&x.estimated);
const row=prior[0], position=row.position;
const augmented=evaluateFeasibleSchedule({...position,adaptiveTurns:2,withStopValues:true});
const {stopValues,...ordinary}=augmented;
assert.deepEqual(ordinary,evaluateFeasibleSchedule({...position,adaptiveTurns:2}));
for(const a of ordinary.actions.filter(a=>a.type==='SCORE_NOW'))assert.equal(stopValues[a.id]*7776n,a.lower);
assert.throws(()=>evaluateFeasibleSchedule({...position,rollsRemaining:0,withStopValues:true}));
const c=decomposedHold(position,row.v1,row.nominee,row.estimated.mean);
const near=(x,y)=>assert(Math.abs(x-y)<1e-14);
near(c.feasible+c.scoringShift,c.bpFixedScore);
near(c.scoringShift,c.modelScoreCost.baseline-c.modelScoreCost.nominee);
near(c.bpFixedScore+c.continuationShift,row.estimated.mean);

if(process.argv.includes('--frozen')){
  const {design,rows}=load('./earlier-hold-decompose-results.json');
  assert.deepEqual(design,DESIGN);
  assert.deepEqual(rows.map(x=>x.seed),prior.map(x=>x.seed));
  for (const [i,r] of rows.entries()){
    const p=prior[i],d=r.components;
    assert.equal(r.baseline,p.v1);
    assert.equal(r.nominee,p.nominee);
    assert.equal(r.priorEstimateBP,p.estimated.mean);
    assert.equal(r.independent.n,DESIGN.pairs);
    assert.equal(r.independent.seedBase,DESIGN.pathSeed+i*1024);
    assert(r.independent.seedBase>p.estimated.seedBase+p.estimated.n);
    near(d.feasible,p.feasibleGapBP);
    near(d.feasible+d.scoringShift,d.bpFixedScore);
    near(d.bpFixedScore+d.continuationShift,r.independent.mean);
    near(d.scoringShift,d.modelScoreCost.baseline-d.modelScoreCost.nominee);
    assert(d.modelScoreCost.baseline>=0&&d.modelScoreCost.nominee>=0);
  }
}
console.log('PASS: unchanged default feasible Qs, exported score scaling, retained candidates and decomposition identities');
