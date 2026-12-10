import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { isMainThread,parentPort,Worker,workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { boundaryBatchValues } from './boundary-batch-values.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream,summarize } from './paired-benchmark.mjs';
import { actionId,suffixBoundary,suffixScore } from './rollout-screen.mjs';
import { classifyOptions } from './threshold-score-audit.mjs';
import { screen } from './whole-board-score-gate.mjs';

export const pilot={seed:300000000,games:120,screenSeed:301000000,validationSeed:302000000,
  stride:512,screenPaths:96,validationPaths:128,minimumBP:0.05,turns:[12,13,14,15,16],
  nomination:'Frozen feasible-schedule gate; first V1 final-roll scoring decision with at least two classified options in the specified turn window',
  comparison:'V1 continuation and exact final four make independent acceptance decisions on the same initial paths; validate every nominated pair on fresh paths using the same exact final seven',
};
const direct=isMainThread?process.argv[1]===fileURLToPath(import.meta.url):workerData?.task==='boundary-confirm';
const replicate=isMainThread?process.argv[3]==='--replication':workerData?.replicate;
const design=replicate?{...pilot,seed:303000000,games:360,screenSeed:304000000,validationSeed:305000000}:pilot;
export function findRoot(seed,guide){
  const stream=fairRollStream(seed);
  const opening={turnsRemaining:28,rollsRemaining:2,currentDice:stream[0][0],
    scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]))};
  const card=suffixBoundary(opening,guide(opening),stream,16,guide);
  const p={turnsRemaining:16,rollsRemaining:2,scorecard:card,currentDice:stream[12][0]};
  let found;
  suffixScore(p,guide(p),stream,guide,(position,action)=>{
    if(found||position.rollsRemaining!==0||!design.turns.includes(position.turnsRemaining)||action.type!=='SCORE_NOW')return;
    const options=classifyOptions(position);
    const a=options.find(o=>o.id===actionId(action));
    if(a&&options.length>=2)found={position,options,a};
  });
  return found;
}
export function pair(binary,root,actions,guide,paths,seed,tail,observeV1){
  const cache=new Map(), samples=[];
  for(let i=0;i<paths;i++){
    const stream=fairRollStream(seed+i);
    samples.push(actions.map(a=>{
      const card=suffixBoundary(root,a,stream,tail,guide);
      const key=JSON.stringify(card);
      if(!cache.has(key))cache.set(key,{index:cache.size,card});
      const p={turnsRemaining:tail,rollsRemaining:2,currentDice:stream[28-tail][0],scorecard:card};
      const v1=observeV1?suffixScore(p,guide(p),stream,guide):null;
      if(observeV1&&i===0)assert.equal(v1,suffixScore(root,a,stream,guide));
      return {id:cache.get(key).index,v1};
    }));
  }
  const {denominator,numerators}=boundaryBatchValues(binary,[...cache.values()].map(x=>x.card),tail);
  return {distinct:cache.size,
    exact:summarize(samples.map(([x,y])=>Number(numerators[y.id]-numerators[x.id])/Number(denominator))),
    v1:observeV1?summarize(samples.map(([x,y])=>y.v1-x.v1)):null,
  };
}
export const accept=x=>x.mean>=design.minimumBP&&(x.approx95?.[0]??-Infinity)>0;
function audit(binary,index,guide){
  const seed=design.seed+index;
  const root=findRoot(seed,guide);
  if(!root)return {seed,eligible:false,selected:false};
  const {position,options,a}=root;
  const plan=screen(root);
  if(!plan.selected)return {seed,eligible:true,selected:false,turns:position.turnsRemaining};
  const b=options.find(x=>x.id===plan.id);
  assert(b&&b.id!==a.id);
  const actions=[a.action,b.action];
  const initial=pair(binary,position,actions,guide,design.screenPaths,design.screenSeed+index*design.stride,4,true);
  const validation=pair(binary,position,actions,guide,design.validationPaths,design.validationSeed+index*design.stride,7,false);
  return {seed,eligible:true,selected:true,position,baseline:a.id,challenger:b.id,margin:plan.margin,
    initial,validation,v1Accept:accept(initial.v1),fourAccept:accept(initial.exact),validationPositive:accept(validation.exact)};
}
if(direct&&isMainThread){
  const binary=process.argv[2]; assert(binary);
  assert(design.screenSeed+design.games*design.stride<design.validationSeed);
  const n=8;
  const rows=(await Promise.all(Array.from({length:n},(_,i)=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{binary,i,n,replicate,task:'boundary-confirm'}});
    w.once('message',resolve); w.once('error',reject);
    w.once('exit',code=>{if(code!==0)reject(new Error('worker exit '+code));});
  })))).flat().sort((a,b)=>a.seed-b.seed);
  assert.equal(rows.length,design.games);
  const picked=rows.filter(r=>r.selected);
  const arm={
    v1:r=>r.v1Accept, four:r=>r.fourAccept,
    union:r=>r.v1Accept||r.fourAccept, intersection:r=>r.v1Accept&&r.fourAccept,
  };
  const expected=(r,acceptance)=>acceptance(r)?r.validation.exact.mean:0;
  const summarizeGate=acceptance=>{
    const yes=picked.filter(acceptance);
    return {selected:yes.length,replicated:yes.filter(r=>r.validationPositive).length,
      validationSigns:[1,0,-1].map(s=>yes.filter(r=>Math.sign(r.validation.exact.mean)===s).length),
      validationPerSelected:yes.length?summarize(yes.map(r=>r.validation.exact.mean)):null,
      validationPerTestedGame:summarize(rows.map(r=>expected(r,acceptance)))};
  };
  const incremental=(a,b)=>summarize(rows.map(r=>expected(r,a)-expected(r,b)));
  const summary={eligible:rows.filter(r=>r.eligible).length,nominated:picked.length,
    v1:summarizeGate(arm.v1),four:summarizeGate(arm.four),
    fourUnique:picked.filter(x=>x.fourAccept&&!x.v1Accept).length,
    v1Unique:picked.filter(x=>x.v1Accept&&!x.fourAccept).length,
    exact4:picked.reduce((s,x)=>s+x.initial.distinct,0),exact7:picked.reduce((s,x)=>s+x.validation.distinct,0)};
  if(replicate)Object.assign(summary,{
    union:summarizeGate(arm.union),intersection:summarizeGate(arm.intersection),
    fourMinusV1:incremental(arm.four,arm.v1),unionMinusV1:incremental(arm.union,arm.v1),
  });
  console.log(JSON.stringify({design,summary,rows},null,2));
}else if(direct){
  const {binary,i,n}=workerData;
  const {guide}=cachedV1Guide();
  const out=[];
  for(let j=i;j<design.games;j+=n){
    const r=audit(binary,j,guide);out.push(r);
    if(r.selected)console.error(r.seed,r.v1Accept,r.fourAccept,r.validation.exact.mean);
  }
  parentPort.postMessage(out);
}
