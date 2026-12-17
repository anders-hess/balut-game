import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {DIST,uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={tail:7,workers:8,rootsPerStratum:3,train:32,test:64,margin:.035,
  rootBase:937101000,suffixBase:937201000,shift:.15};
const den=36n*7776n**BigInt(3*cfg.tail);
const bp=n=>Number(n)/Number(den);
function next(p,guide){
  const a=guide(p);
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}
function branchesFor(p,a){
  if(a.type==='SCORE_NOW')return [{dice:p.currentDice,w:36}];
  const pattern=applyReroll(p.currentDice,a.held,Array(5).fill(0));
  const n=5-a.held.length;
  assert([1,2].includes(n));
  const rows=DIST[n].map(({values,prob})=>{
    let i=0;
    const w=Math.round(prob*36);
    assert(Math.abs(prob-w/36)<1e-14);
    return {dice:pattern.map(x=>x||values[i++]),w};
  });
  assert.equal(rows.reduce((a,b)=>a+b.w,0),36);
  return rows;
}
function nominee(p,base,guide){
  const stop=guide({...p,rollsRemaining:0}), memo=new Map();
  function value(dice){
    const key=dice.slice().sort((x,y)=>x-y).join('');
    if(!memo.has(key)){
      const pp={...p,rollsRemaining:0,currentDice:dice},a=guide(pp),s=expanded(pp,a);
      memo.set(key,{q:a.bpiv,route:Number(a.category==='sixes'&&s.category==='choice'&&s.smallPoints>0)});
    }
    return memo.get(key);
  }
  const options=[stop,...uniqueSubsets(p.currentDice).filter(h=>h.length===3||h.length===4)
    .map(held=>({type:'REROLL',held}))].map(a=>{
      let q=0,routes=0;
      for(const {dice,w} of branchesFor(p,a)){const v=value(dice);q+=w*v.q;routes+=w*v.route;}
      return {a,legacy:q/36,routes,value:(q+cfg.shift*routes)/36};
    });
  const control=options.find(x=>actionId(x.a)===actionId(base));
  assert(control&&Math.abs(control.legacy-base.bpiv)<1e-10);
  assert(options.every(x=>x.legacy<=control.legacy+1e-10));
  const best=options.reduce((b,x)=>x.value>b.value+1e-10?x:b,control);
  if(best===control)return null;
  assert(best.routes>control.routes);
  // Only rank timing/holding; both arms use frozen scorer if they stop.
  return [control,best].map(x=>({...x,a:x.a.type==='SCORE_NOW'?expanded({...p,rollsRemaining:0},x.a):x.a}));
}
function collect(){
  const {guide}=cachedV1Guide(1024),pools=[[],[],[],[]],seen=new Set(),counts=[0,0,0,0],eligible=[0,0],games=8192;
  for(let i=0;i<games;i++){
    const seed=cfg.rootBase+i,seq=fairRollStream(seed);
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    for(let turn=0;turn<=16;turn++){
      const turnsRemaining=28-turn,h=turnsRemaining>=22?0:1; let currentDice=seq[turn][0];
      for(let n=0;n<3;n++){
        const p={scorecard,currentDice,rollsRemaining:2-n,turnsRemaining},v=guide(p),a=next(p,guide);
        if(n===1&&(v.type==='SCORE_NOW'||[3,4].includes(v.held.length))&&currentDice.includes(5)&&currentDice.filter(x=>x===6).length>=2){
          eligible[h]++;
          const actions=nominee(p,v,guide);
          if(actions&&actionId(actions[1].a)===actionId({type:'REROLL',held:[5,6,6]})){
            const stratum=2*h+Number(actions[0].routes>0);
            counts[stratum]++;
            const key=JSON.stringify([turnsRemaining,scorecard,currentDice.slice().sort(),...actions.map(x=>actionId(x.a))]);
            if(!seen.has(key)){
              seen.add(key);pools[stratum].push({seed,p,h,stratum,actions,gain:actions[1].value-actions[0].value,
                hash:Math.imul(seed^(turn*137),0x9e3779b1)>>>0});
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
    for(const r of g.sort((a,b)=>a.hash-b.hash||a.seed-b.seed)){
      if(n===cfg.rootsPerStratum)break;
      if(used.has(r.seed))continue;
      used.add(r.seed);roots.push({...r,i:roots.length});n++;
    }
  }
  assert(roots.length>0);
  return {scanned:{games,eligible,counts,unique:pools.map(p=>p.length)},roots};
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
  const {scanned,roots}=collect(); console.error(JSON.stringify({scanned,seeds:roots.map(r=>r.seed)}));
  const batches=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[process.argv[2],roots.filter((_,i)=>i%cfg.workers===w)]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=batches.flat().sort((a,b)=>a.i-b.i);
  assert.deepEqual(rows.map(x=>x.seed),roots.map(x=>x.seed));
  const summary=Object.fromEntries(['openingNoRoute','openingRoute','midgameNoRoute','midgameRoute'].map((m,h)=>{
    const g=rows.filter(r=>r.stratum===h),means=g.map(r=>r.actions[1].test.mean);
    return [m,{roots:g.length,average:means.length?summarize(means):null,
      positive:means.filter(x=>x>0).length,
      nominalHoldoutWins:g.filter(r=>r.actions[1].test.approx95?.[0]>0).length,
      nominalHoldoutLosses:g.filter(r=>r.actions[1].test.approx95?.[1]<0).length,
      controls:g.map(r=>({seed:r.seed,legacy:r.actions[0].a,train:r.actions[1].train,test:r.actions[1].test}))}];
  }));
  console.log(JSON.stringify({cfg,scanned,summary,rows},null,2));
}
