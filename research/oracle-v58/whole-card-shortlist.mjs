import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread,parentPort,Worker,workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { boundaryBatchValues } from './boundary-batch-values.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream,summarize } from './paired-benchmark.mjs';
import { actionId,suffixBoundary,suffixScore } from './rollout-screen.mjs';
import { trainWholeCardValue } from './whole-card-value-audit.mjs';
import { wholeCardActions } from './whole-card-value.mjs';

const design={
  turns:[28,22,17],rootsPerHorizon:8,rootSeed:526100000,
  screenSeed:526200000,confirmSeed:526300000,pathStride:256,
  screenPaths:48,confirmPaths:96,screenTail:4,confirmTail:7,
  shortlist:3,adaptiveTurns:2,conditioningPrior:32,nominalMinimum:.075,confirmMinimum:.05,
  selection:'First roll at 28 or 22 turns; V1 scoring decision at 17 turns. Distinct fresh trace games.',
  comparison:'Top three challengers per model excluding V1, equal per-arm samples; always evaluate the screen winner on independent paths.'
};
const keys=['schedule','wholeCard'];
const empty=()=>Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
function collect(){
  const {guide}=cachedV1Guide();
  return design.turns.flatMap((turns,g)=>Array.from({length:design.rootsPerHorizon},(_,j)=>{
    const index=g*design.rootsPerHorizon+j,seed=design.rootSeed+index;
    const stream=fairRollStream(seed);
    const start={turnsRemaining:28,rollsRemaining:2,scorecard:empty(),currentDice:stream[0][0]};
    const card=turns===28?start.scorecard:suffixBoundary(start,guide(start),stream,turns,guide);
    let position={turnsRemaining:turns,rollsRemaining:2,scorecard:card,currentDice:stream[28-turns][0]};
    if(turns===17){
      let found=null;
      suffixScore(position,guide(position),stream,guide,(p,a)=>{
        if(p.turnsRemaining===turns&&a.type==='SCORE_NOW')found=p;
      });
      assert(found);
      position=found;
    }
    return {seed,index,position};
  }));
}
function samples(binary,p,arms,guide,n,seed,tail){
  const cards=new Map(), slots=arms.map(()=>[]);
  for(let i=0;i<n;i++){
    const stream=fairRollStream(seed+i);
    for(const [j,g] of arms.entries()){
      const card=suffixBoundary(p,g,stream,tail,guide),key=JSON.stringify(card);
      if(!cards.has(key))cards.set(key,{card,i:cards.size});
      slots[j].push(cards.get(key).i);
    }
  }
  const {numerators,denominator}=boundaryBatchValues(binary,[...cards.values()].map(x=>x.card),tail);
  return {count:cards.size,rows:slots.map((ids,j)=>({id:arms[j].id,
    deltas:ids.map((k,i)=>Number(numerators[k]-numerators[slots[0][i]])/Number(denominator))}))};
}
function example(binary,row,model){
  const p=row.position,{guide}=cachedV1Guide(1024);
  const baseline=actionId(guide(p));
  const legal=evaluateFeasibleSchedule({...p,adaptiveTurns:design.adaptiveTurns}).actions;
  const projected=wholeCardActions(p,model,design.conditioningPrior);
  assert.deepEqual(legal.map(a=>a.id).sort(),projected.map(a=>a.id).sort());
  const byId=new Map(legal.map(a=>[a.id,a]));
  const short=a=>a.map(x=>x.id).filter(id=>id!==baseline).slice(0,design.shortlist);
  const slate={schedule:short(legal),wholeCard:short(projected)};
  assert(keys.every(k=>slate[k].length===design.shortlist)&&byId.has(baseline));
  const union=[baseline,...new Set(keys.flatMap(k=>slate[k]))];
  const screenSeed=design.screenSeed+row.index*design.pathStride;
  const confirmSeed=design.confirmSeed+row.index*design.pathStride;
  const screen=samples(binary,p,union.map(id=>byId.get(id)),guide,design.screenPaths,screenSeed,design.screenTail);
  const s=new Map(screen.rows.map(r=>[r.id,summarize(r.deltas)]));
  const nominees=Object.fromEntries(keys.map(k=>{
    const rank=slate[k].slice().sort((a,b)=>s.get(b).mean-s.get(a).mean||a.localeCompare(b));
    return [k,rank[0]];
  }));
  const c=samples(binary,p,[baseline,...new Set(Object.values(nominees))].map(id=>byId.get(id)),
    guide,design.confirmPaths,confirmSeed,design.confirmTail);
  const cm=new Map(c.rows.map(r=>[r.id,r.deltas]));
  const metrics=Object.fromEntries(keys.map(k=>{
    const id=nominees[k],pilot=s.get(id),validation=summarize(cm.get(id));
    const passed=pilot.mean>=design.nominalMinimum&&(pilot.approx95?.[0]??-Infinity)>0;
    const accepted=passed&&validation.mean>=design.confirmMinimum&&(validation.approx95?.[0]??-Infinity)>0;
    return [k,{id,slate:slate[k],pilot,validation,passed,accepted}];
  }));
  return {...row,baseline,metrics,exact:{screen:screen.count,confirm:c.count},
    sameNominee:nominees.schedule===nominees.wholeCard,
    nomineeDelta:summarize(cm.get(nominees.wholeCard).map((v,i)=>v-cm.get(nominees.schedule)[i]))};
}
function stats(rows){
  const n=rows.length;
  const count=f=>rows.reduce((s,x)=>s+Number(f(x)),0);
  return {n,sameNominee:count(r=>r.sameNominee),
    exact:{screen:count(r=>r.exact.screen),confirm:count(r=>r.exact.confirm)},
    schedule:group('schedule'),wholeCard:group('wholeCard'),
    wholeCardMinusSchedule:summarize(rows.map(r=>r.nomineeDelta.mean))};
  function group(k){
    return {passed:count(r=>r.metrics[k].passed),accepted:count(r=>r.metrics[k].accepted),
      validation:summarize(rows.map(r=>r.metrics[k].validation.mean)),
      positiveValidation:count(r=>r.metrics[k].validation.mean>0),
      acceptedGainPerRoot:count(r=>r.metrics[k].accepted?r.metrics[k].validation.mean:0)/n};
  }
}
function summary(rows){
  return {all:stats(rows),byTurns:Object.fromEntries(design.turns.map(t=>[t,stats(rows.filter(r=>r.position.turnsRemaining===t))]))};
}
if(isMainThread){
  const roots=collect(), mode=process.argv[2];
  if(mode==='--frozen'){
    const a=JSON.parse(readFileSync(new URL('./whole-card-shortlist-results.json',import.meta.url)));
    assert.deepEqual(a.design,design);
    assert.deepEqual(a.rows.map(({seed,position,index})=>({seed,position,index})),roots);
    assert.deepEqual(a.summary,summary(a.rows));
    assert(a.rows.every(r=>keys.every(k=>r.metrics[k].slate.length===3&&
      r.metrics[k].slate.includes(r.metrics[k].id)&&(!r.metrics[k].accepted||r.metrics[k].passed))));
    console.log('PASS: frozen shortlist sizes, root selection and paired aggregates');
  }else{
    assert(mode);assert(Math.max(design.screenPaths,design.confirmPaths)<design.pathStride);
    assert(design.screenSeed+roots.length*design.pathStride<design.confirmSeed);
    const model=trainWholeCardValue(),jobs=8;
    console.error('trained fixed scorecard model');
    const rows=(await Promise.all(Array.from({length:jobs},(_,i)=>new Promise((resolve,reject)=>{
      const w=new Worker(new URL(import.meta.url),{workerData:{binary:mode,model,chunk:roots.filter((_,k)=>k%jobs===i)}});
      w.once('message',resolve);w.once('error',reject);w.once('exit',c=>{if(c)reject(Error('worker '+c));});
    })))).flat().sort((a,b)=>a.index-b.index);
    assert.deepEqual(rows.map(x=>x.seed),roots.map(x=>x.seed));
    console.log(JSON.stringify({design,summary:summary(rows),rows},null,2));
  }
}else{
  const {binary,chunk,model}=workerData;
  parentPort.postMessage(chunk.map(r=>{
    const a=example(binary,r,model);
    console.error('completed',a.seed,a.position.turnsRemaining,
      a.metrics.schedule.validation.mean,a.metrics.wholeCard.validation.mean);
    return a;
  }));
}
