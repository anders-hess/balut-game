import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {phase} from './local-choice-quota-model.mjs';
import {fix,makePlan,screen} from './local-score-aware-hold-model.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={tail:7,workers:8,paths:24,rootsPerPhase:12,rootBudget:4096,rootBase:921901000,suffixBase:922001000,...screen};
const den=36n*7776n**BigInt(3*cfg.tail);
const bp=n=>Number(n)/Number(den);
const same=(a,b)=>actionId(a)===actionId(b);
function collect(h,guide){
  let eligible=0,seeds=0;
  const rows=[];
  for(;seeds<cfg.rootBudget&&rows.length<cfg.rootsPerPhase;seeds++){
    const seed=cfg.rootBase+2*seeds+h, stream=fairRollStream(seed);
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    for(let turn=0;turn<14;turn++){
      const turnsRemaining=28-turn;
      if(turnsRemaining<(h===0?22:15))break;
      let currentDice=stream[turn][0];
      let nomination=false;
      for(let n=0;n<3;n++){
        const p={scorecard,currentDice,rollsRemaining:2-n,turnsRemaining},a=guide(p);
        if(n===1&&phase(turnsRemaining)===h&&(a.type==='SCORE_NOW'||a.held.length>=3)){
          eligible++;
          const r=makePlan(p,a,guide);
          if(r){rows.push({h,p,seed,...r});nomination=true;break;}
        }
        if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,fix(p,a));break;}
        assert(n<2);
        currentDice=applyReroll(currentDice,a.held,stream[turn][n+1]);
      }
      if(nomination)break;
    }
  }
  assert.equal(rows.length,cfg.rootsPerPhase);
  return {eligible,seeds,rows};
}
function endpoints(p,a,guide){
  const faces=[1,2,3,4,5,6];
  let dice=[p.currentDice];
  if(a.type==='REROLL'){
    dice=a.held.length===4?faces.map(f=>[...a.held,f]):
      faces.flatMap(f=>faces.map(g=>[...a.held,f,g]));
  }
  return dice.map(currentDice=>{
    const pp={...p,currentDice,rollsRemaining:0}, base=guide(pp);
    if(a.type==='SCORE_NOW')assert(same(a,base));
    return {p:pp,score:fix(pp,base)};
  });
}
function audit(bin,input){
  const {guide}=cachedV1Guide(512),continuation=p=>fix(p,guide(p));
  return input.map(r=>{
    const branches=[r.a,r.b].map(({a})=>endpoints(r.p,a,guide)), cards=new Map(),seq=[];
    for(let j=0;j<cfg.paths;j++){
      const stream=fairRollStream(cfg.suffixBase+64*r.i+j);
      seq.push(branches.map(arm=>arm.map(({p,score})=>{
        const card=suffixBoundary(p,score,stream,cfg.tail,continuation),key=JSON.stringify(card);
        if(!cards.has(key))cards.set(key,{i:cards.size,card});
        return cards.get(key).i;
      })));
    }
    const input=[...cards.values()].map(x=>x.card);
    const ex=boundaryBatchValues(bin,input,cfg.tail,{mode:'shared',cap:100000,timeout:140000});
    const cold=boundaryBatchValues(bin,input.slice(0,2),cfg.tail,{mode:'cold',cap:100000});
    assert.equal(ex.denominator*36n,den);
    assert.deepEqual(ex.numerators.slice(0,2),cold.numerators);
    const gaps=seq.map(([a,b])=>{
      const value=ix=>ix.reduce((s,i)=>s+ex.numerators[i],0n)*BigInt(36/ix.length);
      return value(b)-value(a);
    });
    const sum=gaps.reduce((s,v)=>s+v,0n),estimate=summarize(gaps.map(bp));
    assert(Math.abs(bp(sum)/cfg.paths-estimate.mean)<1e-12);
    return {...r,estimate,sum:String(sum),endpoints:input.length,branches:branches.map(x=>x.length)};
  });
}
if(!isMainThread)parentPort.postMessage(audit(...workerData));
else{
  assert(process.argv[2]&&cfg.rootBase+2*cfg.rootBudget<cfg.suffixBase&&cfg.paths<=64);
  const {guide}=cachedV1Guide(512),counts=[0,1].map(h=>collect(h,guide));
  const roots=counts.flatMap(x=>x.rows).map((r,i)=>({...r,i}));
  assert.equal(new Set(roots.map(r=>r.seed)).size,roots.length);
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[process.argv[2],roots.filter((_,i)=>i%cfg.workers===w)]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flat().sort((a,b)=>a.i-b.i);
  assert.deepEqual(rows.map(x=>x.seed),roots.map(x=>x.seed));
  const summary=Object.fromEntries(['opening','midgame'].map((m,h)=>{
    const g=rows.filter(r=>r.h===h);
    return [m,{seeds:counts[h].seeds,eligible:counts[h].eligible,roots:g.length,positive:g.filter(r=>r.estimate.mean>0).length,
      local:summarize(g.map(r=>r.estimate.mean)),worst:g.slice().sort((a,b)=>a.estimate.mean-b.estimate.mean)[0].i}];
  }));
  console.log(JSON.stringify({cfg,denominator:String(den),summary},null,2).slice(0,-2)+',\n  "rows":[\n'+rows.map(x=>'    '+JSON.stringify(x)).join(',\n')+'\n  ]\n}');
}
