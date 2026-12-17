import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore,calcTotals} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={tail:7,workers:8,rootsPerStratum:6,train:32,test:64,margin:.035,
  rootBase:936501000,suffixBase:936601000};
const den=36n*7776n**BigInt(3*cfg.tail);
const bp=n=>Number(n)/Number(den);
const limits={fours:[52,20],fives:[65,25],sixes:[78,30],choice:[100,30]};
function next(p,guide){
  const a=guide(p);
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}
function branchesFor(p,a){
  if(a.type==='SCORE_NOW')return [{dice:p.currentDice,w:36}];
  const pattern=applyReroll(p.currentDice,a.held,Array(5).fill(0));
  assert.equal(pattern.filter(x=>x===0).length,1);
  return Array.from({length:6},(_,i)=>({dice:pattern.map(x=>x||i+1),w:6}));
}
function candidates(p){
  return Object.entries(limits).flatMap(([category,[threshold,max]])=>{
    const row=p.scorecard[category],slots=row.filter(v=>v===null).length;
    const gap=threshold-row.reduce((n,x)=>n+(x??0),0),smallPoints=calculateScore(category,p.currentDice);
    if(!slots||gap<=0||gap>max*slots||!smallPoints||category==='choice'&&smallPoints===25)return [];
    const need=Math.max(0,gap-max*(slots-1));
    const bank=smallPoints>=gap;
    const positivePressure=need>0&&smallPoints>=need;
    if(!bank&&!positivePressure&&smallPoints*slots<gap)return [];
    return [{a:{type:'SCORE_NOW',category,smallPoints},gap,slots,need,bank,positivePressure}];
  });
}
function collect(){
  const {guide}=cachedV1Guide(1024),pools=[[],[]],seen=new Set(),counts=[0,0],games=4096;
  for(let i=0;i<games;i++){
    const seed=cfg.rootBase+i,seq=fairRollStream(seed);
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    for(let turn=0;turn<=10;turn++){
      const turnsRemaining=28-turn,h=turnsRemaining>=22?0:1; let currentDice=seq[turn][0];
      for(let n=0;n<3;n++){
        const p={scorecard,currentDice,rollsRemaining:2-n,turnsRemaining},a=next(p,guide);
        if(n===1&&a.type==='REROLL'&&a.held.length===4&&new Set(currentDice).size===3){
          const c=candidates(p);
          if(c.length){
            counts[h]++;
            const key=JSON.stringify([turnsRemaining,scorecard,currentDice.slice().sort(),actionId(a)]);
            if(!seen.has(key)){
              seen.add(key);pools[h].push({seed,p,h,actions:[{a},...c],hash:Math.imul(seed^(turn*137),0x9e3779b1)>>>0});
            }
          }
        }
        if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,a);break;}
        assert(n<2); currentDice=applyReroll(currentDice,a.held,seq[turn][n+1]);
      }
    }
  }
  const used=new Set(),roots=[];
  for(const g of pools){
    let n=0;
    for(const r of g.sort((a,b)=>a.hash-b.hash)){
      if(n===cfg.rootsPerStratum)break;
      if(used.has(r.seed))continue;
      used.add(r.seed);roots.push({...r,i:roots.length});n++;
    }
    assert.equal(n,cfg.rootsPerStratum);
  }
  return {scanned:{games,counts,unique:pools.map(p=>p.length)},roots};
}
function audit(bin,input){
  const {guide}=cachedV1Guide(512),continuation=p=>next(p,guide);
  return input.map(r=>{
    const groups=new Map();
    const branches=r.actions.map(({a})=>{
      const byScore=new Map();
      for(const {dice,w} of branchesFor(r.p,a)){
        const p={...r.p,currentDice:dice,rollsRemaining:0},score=a.type==='SCORE_NOW'?a:continuation(p),k=actionId(score);
        if(!groups.has(k))groups.set(k,{p,score,i:groups.size});
        const i=groups.get(k).i;
        byScore.set(i,(byScore.get(i)??0)+w);
      }
      assert.equal([...byScore.values()].reduce((s,v)=>s+v,0),36);
      return [...byScore];
    });
    const after=[...groups].map(([key,{p,score}])=>({key,card:applyScore(p.scorecard,p.currentDice,score)}));
    const cards=new Map(),seq=[],paths=cfg.train+cfg.test;
    for(let j=0;j<paths;j++){
      const stream=fairRollStream(cfg.suffixBase+128*r.i+j);
      seq.push([...groups.values()].map(({p,score})=>{
        const card=suffixBoundary(p,score,stream,cfg.tail,continuation),key=JSON.stringify(card);
        if(!cards.has(key))cards.set(key,{i:cards.size,card});
        return cards.get(key).i;
      }));
    }
    const input=[...cards.values()].map(x=>x.card);
    const ex={numerators:[]};
    for(let i=0;i<input.length;i+=72){
      const batch=input.slice(i,i+72);
      const h=boundaryBatchValues(bin,batch,cfg.tail,{mode:'shared',cap:100000,timeout:180000});
      const cold=boundaryBatchValues(bin,batch.slice(0,1),cfg.tail,{mode:'cold',cap:100000});
      assert.equal(h.denominator*36n,den);
      assert.equal(h.numerators[0],cold.numerators[0]);
      ex.numerators.push(...h.numerators);
    }
    const labels=after.map((x,i)=>{
      const ds=seq.map(ix=>36n*(ex.numerators[ix[i]]-ex.numerators[ix[0]]));
      return {...x,train:summarize(ds.slice(0,cfg.train).map(bp)),test:summarize(ds.slice(cfg.train).map(bp))};
    });
    const values=seq.map(ix=>branches.map(arm=>arm.reduce((s,[z,w])=>s+BigInt(w)*ex.numerators[ix[z]],0n)));
    const actionLabels=r.actions.map((a,i)=>{
      const ds=values.map(q=>q[i]-q[0]);
      const train=summarize(ds.slice(0,cfg.train).map(bp)),test=summarize(ds.slice(cfg.train).map(bp));
      const [m,n]=[ds.slice(0,cfg.train),ds.slice(cfg.train)].map(x=>x.reduce((s,v)=>s+v,0n));
      assert(Math.abs(bp(m)/cfg.train-train.mean)<1e-12&&Math.abs(bp(n)/cfg.test-test.mean)<1e-12);
      return {...a,train,test,trainSum:String(m),testSum:String(n)};
    });
    const selected=actionLabels.reduce((i,x,j)=>x.train.mean>actionLabels[i].train.mean?j:i,0);
    const pick=actionLabels[selected].train.mean>=cfg.margin?selected:0;
    return {...r,actions:actionLabels,labels,branches,pick,endpoints:input.length};
  });
}
if(!isMainThread)parentPort.postMessage(audit(...workerData));
else{
  assert(process.argv[2]&&cfg.train+cfg.test<=128);
  const {scanned,roots}=collect();
  const batches=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[process.argv[2],roots.filter((_,i)=>i%cfg.workers===w)]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=batches.flat().sort((a,b)=>a.i-b.i);
  assert.deepEqual(rows.map(x=>x.seed),roots.map(x=>x.seed));
  const summary=Object.fromEntries(['opening','earlyMiddle'].map((m,h)=>{
    const g=rows.filter(r=>r.h===h),picked=g.filter(r=>r.pick!==0);
    return [m,{roots:g.length,compared:g.reduce((s,r)=>s+r.actions.length-1,0),selected:picked.length,
      nominalHoldoutWins:picked.filter(r=>r.actions[r.pick].test.approx95?.[0]>0).length,
      nominalHoldoutLosses:picked.filter(r=>r.actions[r.pick].test.approx95?.[1]<0).length,
      selectedControls:picked.map(r=>({seed:r.seed,action:r.actions[r.pick].a,train:r.actions[r.pick].train,test:r.actions[r.pick].test}))}];
  }));
  console.log(JSON.stringify({cfg,scanned,summary,rows},null,2));
}
