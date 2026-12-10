import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread,parentPort,Worker,workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { evaluate } from './action-bellman.mjs';
import { boundaryBatchValues } from './boundary-batch-values.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { reachFirstRoll } from './eight-turn-expectation.mjs';
import { applyReroll,fairRollStream,summarize } from './paired-benchmark.mjs';
import { actionId,applyScore,suffixBoundary } from './rollout-screen.mjs';
import { delta,features,predict,trainRidge } from './afterstate-score-model.mjs';

const cfg={base:812390000,boards:120,train:80,workers:8,paths:64,evalPaths:128,tail:4,lambda:.08,threshold:.10};
const ds=7776n**BigInt(3*cfg.tail);
const horizon=i=>[24,22,18,15][i%4];
const phase=t=>t>=22?'opening':'midgame';
function countKey(card){
  const {categoryTotals,totalSmall}=calcTotals(card);
  return [...CATEGORIES.map(c=>card[c].filter(v=>v===null).length),
    ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
    ...['straight','fullHouse','balut'].map(c=>card[c].filter(v=>v>0).length),totalSmall].join(',');
}
function processRoot(bin,i){
  const seed=cfg.base+i,turns=horizon(i),{guide}=cachedV1Guide(512),first=reachFirstRoll(seed,guide,turns,i%20===0);
  const stream=fairRollStream(seed)[28-turns];
  let p=first,v1=guide(p);
  while(v1.type!=='SCORE_NOW'){
    p={...p,rollsRemaining:p.rollsRemaining-1,currentDice:applyReroll(p.currentDice,v1.held,stream[3-p.rollsRemaining])};
    v1=guide(p);
  }
  const actions=evaluate({...p,lookahead:1}).actions.filter(a=>a.type==='SCORE_NOW');
  const base=actions.findIndex(a=>a.id===actionId(v1));
  assert(base>=0&&actions.length>1);
  const baseline=features(applyScore(p.scorecard,p.currentDice,actions[base]));
  const x=actions.map(a=>delta(features(applyScore(p.scorecard,p.currentDice,a)),baseline));
  const idsForActions=actions.map(()=>[]),cards=new Map(),paths=i<cfg.train?cfg.paths:cfg.evalPaths;
  for(let j=0;j<paths;j++){
    const innovations=fairRollStream(860000000+256*i+j);
    actions.forEach((action,k)=>{
      const card=suffixBoundary(p,action,innovations,cfg.tail,guide);
      const key=countKey(card);
      if(!cards.has(key))cards.set(key,{card,i:cards.size});
      idsForActions[k].push(cards.get(key).i);
    });
  }
  const q=boundaryBatchValues(bin,[...cards.values()].map(x=>x.card),cfg.tail,{mode:'shared',cap:100000});
  assert.equal(q.denominator,ds);
  const diffs=idsForActions.map(js=>js.reduce((s,j,k)=>s+q.numerators[j]-q.numerators[idsForActions[base][k]],0n));
  return {seed,turns,rerolls:p.rollsRemaining,base:actions[base].id,paths,cards:cards.size,
    actions:actions.map((a,k)=>({id:a.id,x:x[k],delta:Math.round(1e8*Number(diffs[k])/Number(ds*BigInt(paths)))/1e8}))};
}
function summary(rows){
  assert.deepEqual(rows.map(r=>r.seed),Array.from({length:cfg.boards},(_,i)=>cfg.base+i));
  const model=trainRidge(rows.slice(0,cfg.train).flatMap(r=>r.actions.filter(a=>a.id!==r.base)
    .map(a=>({x:a.x,y:a.delta,w:1/(r.actions.length-1)}))),cfg.lambda);
  const outcomes=rows.slice(cfg.train).map(r=>{
    assert.equal(r.actions.find(a=>a.id===r.base)?.delta,0);
    const scored=r.actions.map(a=>({...a,value:predict(model,a.x)}))
      .sort((a,b)=>b.value-a.value||a.id.localeCompare(b.id));
    const a=scored[0].value>=cfg.threshold?scored[0]:scored.find(a=>a.id===r.base);
    return {seed:r.seed,turns:r.turns,base:r.base,chosen:a.id,estimatedGap:a.delta,
      predictedGap:a.value,oracleEstimatedMaximum:Math.max(...r.actions.map(a=>a.delta))};
  });
  return {train:cfg.train,holdout:outcomes.length,model,actions:rows.reduce((n,r)=>n+r.actions.length,0),
    distinctBoundaryComputations:rows.reduce((n,r)=>n+r.cards,0),
    phases:Object.fromEntries(['opening','midgame'].map(p=>{
      const a=outcomes.filter(r=>phase(r.turns)===p);
      return [p,{positions:a.length,changes:a.filter(r=>r.chosen!==r.base).length,
        better:a.filter(r=>r.estimatedGap>0).length,worse:a.filter(r=>r.estimatedGap<0).length,
        gaps:summarize(a.map(r=>r.estimatedGap))}];
    })),outcomes};
}
const sparse=x=>x.flatMap((v,i)=>v===0?[]:[[i,v]]);
const encode=rows=>rows.map(r=>({...r,actions:r.actions.map(a=>({...a,x:sparse(a.x)}))}));
const decode=(rows,n)=>rows.map(r=>({...r,actions:r.actions.map(a=>{
  const x=Array(n).fill(0);
  for(const [i,v] of a.x){assert(i>=0&&i<n&&Number.isFinite(v)&&x[i]===0&&v!==0);x[i]=v;}
  return {...a,x};
})}));
if(!isMainThread){
  const [bin,w]=workerData;
  parentPort.postMessage(Array.from({length:cfg.boards},(_,i)=>i).flatMap(i=>Math.floor(i/4)%cfg.workers===w?[processRoot(bin,i)]:[]));
}else if(process.argv[2]==='--frozen'){
  const f=JSON.parse(readFileSync(new URL('./afterstate-score-audit-results.json',import.meta.url)));
  assert.deepEqual(f.cfg,cfg);assert.deepEqual(f.summary,summary(decode(f.rows,f.summary.model.length)));
  console.log('PASS: frozen afterstate fit and disjoint scoring validation');
}else{
  const args=process.argv.slice(2);assert.equal(args.length,1);
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[args[0],w]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flat().sort((a,b)=>a.seed-b.seed);
  console.log(JSON.stringify({cfg,summary:summary(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    encode(rows).map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
