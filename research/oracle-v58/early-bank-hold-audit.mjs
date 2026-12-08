import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { evaluate } from './action-bellman.mjs';
import { boundaryBatchValues } from './boundary-batch-values.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { actionId, suffixBoundary, suffixScore } from './rollout-screen.mjs';

const design={
  rootSeed:522100000, rootGames:128, testedPerPhase:8,
  phases:{ early:[23,28], middle:[16,22] },
  screenSeed:522200000, confirmSeed:522300000, stride:256,
  screenPaths:32, confirmPaths:96, screenTail:4, confirmTail:7,
  screenMinimum:.075, confirmMinimum:.05,
  selection:'First positive V1 bank with a reroll still available, in each phase, per unmodified V1 game. At most one root per game for the whole evaluation, earliest game first.',
  interpretation:'Verification uses independent dice. Subsequent policy is V1 until exact final turns. Conditional on the fixed board, not a whole-game result.'
};

function collect(){
  const {guide}=cachedV1Guide(512), phases=Object.entries(design.phases);
  const roots=Object.fromEntries(phases.map(([phase])=>[phase,[]]));
  const incidence=Object.fromEntries(phases.map(([phase])=>[phase,{games:0,turns:0,bank:0}]));
  for(let i=0;i<design.rootGames;i++){
    const seed=design.rootSeed+i,stream=fairRollStream(seed);
    const start={turnsRemaining:28,rollsRemaining:2,currentDice:stream[0][0],
      scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]))};
    const opportunities={};
    suffixScore(start,guide(start),stream,guide,(p,a)=>{
      const phase=phases.find(([,r])=>p.turnsRemaining>=r[0]&&p.turnsRemaining<=r[1])?.[0];
      if(!phase)return;
      if(p.rollsRemaining===2)incidence[phase].turns++;
      if(!p.rollsRemaining||a.type!=='SCORE_NOW'||a.smallPoints<=0)return;
      incidence[phase].bank++;
      opportunities[phase]??={seed,phase,position:p,base:actionId(a)};
    });
    let selected=false;
    for(const [phase] of phases){
      const o=opportunities[phase];
      if(o){
        incidence[phase].games++;
        if(!selected&&roots[phase].length<design.testedPerPhase){
          roots[phase].push(o); selected=true;
        }
      }
    }
  }
  for(const rows of Object.values(roots))assert.equal(rows.length,design.testedPerPhase,'too few qualifying banks');
  return {incidence,roots:Object.values(roots).flat().map((r,index)=>({...r,index}))};
}
function endpoints(binary,p,arms,guide,n,seed,tail){
  const cards=new Map(), slots=arms.map(()=>[]);
  for(let i=0;i<n;i++){
    const stream=fairRollStream(seed+i);
    for(const [j,g] of arms.entries()){
      const card=suffixBoundary(p,g,stream,tail,guide), key=JSON.stringify(card);
      if(!cards.has(key))cards.set(key,{card,i:cards.size});
      slots[j].push(cards.get(key).i);
    }
  }
  const {numerators,denominator}=boundaryBatchValues(binary,[...cards.values()].map(x=>x.card),tail);
  return {count:cards.size,results:slots.slice(1).map((ids,j)=>({id:arms[j+1].id,...summarize(ids.map(
    (k,i)=>Number(numerators[k]-numerators[slots[0][i]])/Number(denominator)))}))};
}
function audit(binary,row){
  const {position:p,index}=row, {guide}=cachedV1Guide(1024);
  const legal=evaluate({...p,lookahead:1}).actions;
  const bank=legal.find(a=>a.id===row.base);
  const holds=legal.filter(a=>a.type==='REROLL');
  assert.equal(actionId(guide(p)),row.base);
  assert(bank?.type==='SCORE_NOW'&&holds.length>0&&p.rollsRemaining>0);
  const a=endpoints(binary,p,[bank,...holds],guide,design.screenPaths,design.screenSeed+index*design.stride,design.screenTail);
  const top=a.results.slice().sort((x,y)=>y.mean-x.mean||x.id.localeCompare(y.id))[0];
  const nominated=top.mean>=design.screenMinimum&&top.approx95[0]>0;
  let confirm=null, confirmed=false;
  if(nominated){
    const c=endpoints(binary,p,[bank,holds.find(x=>x.id===top.id)],guide,
      design.confirmPaths,design.confirmSeed+index*design.stride,design.confirmTail);
    confirm={...c.results[0],exactValues:c.count};
    confirmed=confirm.mean>=design.confirmMinimum&&confirm.approx95[0]>0;
  }
  return {...row,holdCount:holds.length,screenExactValues:a.count,screen:top,
    nominated,confirm,confirmed};
}
const followup={ seed:522400000, paths:256, stride:1024, tail:7,
  selection:'Highest pilot mean within each phase, only as a check for false-negative screening. Same forced action on fresh paths.',
  fixtures:[522100001,522100016] };
function missedAudit(binary,r){
  const p=r.position,{guide}=cachedV1Guide(1024);
  const a=evaluate({...p,lookahead:1}).actions;
  const bank=a.find(x=>x.id===r.base), hold=a.find(x=>x.id===r.screen.id);
  assert(bank?.type==='SCORE_NOW'&&hold?.type==='REROLL'&&!r.nominated);
  const seed=followup.seed+followup.fixtures.indexOf(r.seed)*followup.stride;
  const q=endpoints(binary,p,[bank,hold],guide,followup.paths,seed,followup.tail);
  return {seed:r.seed,phase:r.phase,bank:bank.id,hold:hold.id,rollsRemaining:p.rollsRemaining,
    pilotMean:r.screen.mean,paths:followup.paths,independentSeed:seed,
    priorScreenGateUnchanged:!r.nominated,exactValues:q.count,independent:q.results[0]};
}
function verifyFrozen(result) {
  const {incidence,roots}=collect();
  assert.deepEqual(result.design,design);
  assert.deepEqual(result.incidence,incidence);
  assert.deepEqual(result.rows.map(({seed,phase,position,base,index})=>({seed,phase,position,base,index})),roots);
  for(const r of result.rows){
    const legal=evaluate({...r.position,lookahead:1}).actions;
    assert.equal(r.holdCount,legal.filter(a=>a.type==='REROLL').length);
    assert(legal.some(a=>a.type==='REROLL'&&a.id===r.screen.id));
    assert.equal(r.nominated,r.screen.mean>=design.screenMinimum&&r.screen.approx95[0]>0);
    assert.equal(r.confirmed,Boolean(r.confirm&&r.confirm.mean>=design.confirmMinimum&&r.confirm.approx95[0]>0));
  }
}
if(isMainThread && process.argv[2]==='--frozen'){
  verifyFrozen(JSON.parse(readFileSync(new URL('./early-bank-hold-audit-results.json',import.meta.url))));
  console.log('PASS: frozen incidence, selected roots, legal holds and thresholds');
}else if(isMainThread && process.argv[2]==='--followup'){
  const binary=process.argv[3];assert(binary);
  const pilot=JSON.parse(readFileSync(new URL('./early-bank-hold-audit-results.json',import.meta.url)));
  verifyFrozen(pilot);
  const selected=['early','middle'].map(phase=>pilot.rows.filter(r=>r.phase===phase)
    .sort((a,b)=>b.screen.mean-a.screen.mean)[0]);
  assert.deepEqual(selected.map(x=>x.seed),followup.fixtures);
  const rows=await Promise.all(selected.map(r=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{binary,follow:r}});
    w.once('message',resolve);w.once('error',reject);w.once('exit',c=>{if(c)reject(Error('worker '+c));});
  })));
  console.log(JSON.stringify({design:followup,rows},null,2));
}else if(isMainThread){
  const {incidence,roots}=collect();
  if(process.argv[2]==='--incidence')console.log(JSON.stringify({design,incidence,roots},null,2));
  else{
    const binary=process.argv[2];assert(binary);
    console.error('incidence',JSON.stringify(incidence));
    const jobs=8;
    const rows=(await Promise.all(Array.from({length:jobs},(_,i)=>new Promise((resolve,reject)=>{
      const w=new Worker(new URL(import.meta.url),{workerData:{binary,chunk:roots.filter((_,k)=>k%jobs===i)}});
      w.once('message',resolve);w.once('error',reject);w.once('exit',c=>{if(c)reject(Error('worker '+c));});
    })))).flat().sort((a,b)=>a.index-b.index);
    assert.deepEqual(rows.map(x=>x.seed),roots.map(x=>x.seed));
    assert.equal(new Set(rows.map(x=>x.seed)).size,rows.length);
    const sum=(r,f)=>r.reduce((n,x)=>n+f(x),0);
    const phases=Object.fromEntries(Object.keys(incidence).map(phase=>{
      const r=rows.filter(x=>x.phase===phase);
      return [phase,{roots:r.length,holds:sum(r,x=>x.holdCount),
        screenExactValues:sum(r,x=>x.screenExactValues),screenPositive:sum(r,x=>x.screen.mean>0),
        nominated:sum(r,x=>x.nominated),confirmed:sum(r,x=>x.confirmed),
        confirmExactValues:sum(r,x=>x.confirm?.exactValues??0)}];
    }));
    console.log(JSON.stringify({design,incidence,phases,rows},null,2));
  }
}else if(workerData.follow){
  parentPort.postMessage(missedAudit(workerData.binary,workerData.follow));
}else{
  const {binary,chunk}=workerData;
  parentPort.postMessage(chunk.map(r=>{
    const v=audit(binary,r);
    console.error('completed',v.seed,v.phase,v.screen.mean,v.nominated,v.confirm?.mean,v.confirmed);
    return v;
  }));
}
