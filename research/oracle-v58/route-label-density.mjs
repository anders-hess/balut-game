import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {applyReroll,fairRollStream,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {mix,frozen} from './paired-card-value.mjs';

import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {trainLocal,localForecast} from './local-aftercard.mjs';
const cfg={games:512,paths:12,trainN:5,testN:3,maxGap:.4,trainPrefix:947301000,testPrefix:947401000,trainSuffix:947501000,testSuffix:947601000};
const {guide}=cachedV1Guide(512),play=p=>frozen(p,guide);
const key=c=>JSON.stringify(CATEGORIES.map(k=>[...c[k]].map(x=>x??-1).sort((a,b)=>a-b)));
const cell=r=>r.phase+'|'+[r.base,r.alt].map(a=>a.category+':'+Number(a.smallPoints>0)+':'+Number(r.p.scorecard[a.category].filter(x=>x===null).length>=2)).sort().join('/');
function pool(offset){
 const m=new Map();
 for(let i=0;i<cfg.games;i++){
  const seed=offset+i,seq=fairRollStream(seed);
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let t=0;t<=16;t++){
   let currentDice=seq[t][0];
   for(let j=0;j<3;j++){
    const p={scorecard,currentDice,turnsRemaining:28-t,rollsRemaining:2-j}, a=play(p);
    if(a.type==='SCORE_NOW'){
     if(t>0){
      const opts=CATEGORIES.map(category=>{
       const b=bpivScoreNow(category,currentDice,scorecard,28-t);
       return b?{type:'SCORE_NOW',category,...b}:null;
      }).filter(Boolean).sort((x,y)=>y.bpiv-x.bpiv);
      const base=opts.find(o=>o.category===a.category), phase=t<=6?'opening':'midgame';
      assert(base);
      for(const zero of [false,true]){
       const alt=opts.find(o=>o.category!==base.category&&(o.smallPoints===0)===zero);
       if(alt&&base.bpiv-alt.bpiv<=cfg.maxGap){
        const r={seed,p,phase,base,alt,zero,rank:mix(seed^Math.imul(t,0x972d07))};
        const k=cell(r)+'|'+Number(zero);
        if(!m.has(k))m.set(k,[]);
        m.get(k).push(r);
       }
      }
     }
     scorecard=applyScore(scorecard,currentDice,a);break;
    }
    currentDice=applyReroll(currentDice,a.held,seq[t][j+1]);
   }
  }
 }
 return m;
}
function plan(){
 const a=pool(cfg.trainPrefix),b=pool(cfg.testPrefix),used=new Set(),cards=new Set(),cells=[];
 function pick(rows,n,ss,kk){
  const out=[];
  for(const r of rows.slice().sort((x,y)=>x.rank-y.rank||x.seed-y.seed)){
   const k=key(r.p.scorecard);
   if(ss.has(r.seed)||kk.has(k))continue;
   ss.add(r.seed);kk.add(k);out.push(r);
   if(out.length===n)break;
  }
  return out;
 }
 for(const phase of ['opening','midgame'])for(const z of [0,1]){
  const ordered=[...a.keys()].filter(k=>k.startsWith(phase+'|')&&k.endsWith('|'+z))
    .sort((x,y)=>a.get(y).length-a.get(x).length||x.localeCompare(y));
  for(const k of ordered){
   const ss=new Set(used),kk=new Set(cards),train=pick(a.get(k),cfg.trainN,ss,kk),test=pick(b.get(k)??[],cfg.testN,ss,kk);
   if(train.length<cfg.trainN||test.length<cfg.testN)continue;
   for(const r of [...train,...test]){used.add(r.seed);cards.add(key(r.p.scorecard));}
   cells.push({key:k,trainCount:a.get(k).length,testCount:b.get(k).length,train,test});
   break;
  }
 }
 assert.equal(cells.length,4);
 return {cells,train:cells.flatMap(c=>c.train),test:cells.flatMap(c=>c.test)};
}
function label(r,i,offset,bin){
 const deck=[],index=new Map(),pairs=[];
 for(let j=0;j<cfg.paths;j++){
  const stream=fairRollStream(offset+i*128+j);
  pairs.push([r.base,r.alt].map(a=>{
   const c=suffixBoundary(r.p,a,stream,7,play),key=JSON.stringify(c);
   if(!index.has(key)){index.set(key,deck.length);deck.push(c);}
   return index.get(key);
  }));
 }
 const out=boundaryBatchValues(bin,deck,7,{cap:100000,mode:'shared'});
 assert.equal(out.denominator,7776n**21n);
 assert.equal(out.numerators[0],boundaryBatchValues(bin,[deck[0]],7,{cap:100000,mode:'cold'}).numerators[0]);
 const differences=pairs.map(([a,b])=>Number(out.numerators[b]-out.numerators[a])/Number(out.denominator));
 return {firstSeed:offset+i*128,distinctEndpoints:deck.length,differences,summary:summarize(differences)};
}

if(!isMainThread){
 const {bin,tasks}=workerData;
 parentPort.postMessage(tasks.map(({r,i,offset,role})=>({role,i,r:{...r,control:label(r,i,offset,bin)}})));
}else{
 const {cells,train,test}=plan();
 const tasks=[...train.map((r,i)=>({r,i,offset:cfg.trainSuffix,role:'train'})),...test.map((r,i)=>({r,i,offset:cfg.testSuffix,role:'test'}))];
 if(process.argv[3]==='--plan'){
  console.log(JSON.stringify({cfg,cells}));process.exit(0);
 }
 const bin=process.argv[2],parts=await Promise.all(Array.from({length:6},(_,w)=>new Promise((res,rej)=>{
  const worker=new Worker(new URL(import.meta.url),{workerData:{bin,tasks:tasks.filter((_,i)=>i%6===w)}});
  worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
 })));
 const rows=parts.flat();
 const fresh=rows.filter(x=>x.role==='train').sort((a,b)=>a.i-b.i).map(x=>x.r);
 const tested=rows.filter(x=>x.role==='test').sort((a,b)=>a.i-b.i).map(x=>x.r);
 const baseline=trainLocal(test),aug=trainLocal(test,fresh,baseline.best);
 const results=tested.map(r=>{
   const b=localForecast(r,baseline),a=localForecast(r,aug),y=r.control.summary.mean;
   return {phase:r.phase,seed:r.seed,cell:cell(r),y,baseline:b,augmented:a};
 });
 const summarizePhase=p=>{
  const s=results.filter(r=>r.phase===p);
  return {n:s.length,before:s.filter(r=>r.baseline.supported).length,after:s.filter(r=>r.augmented.supported).length,
  baseline:summarize(s.map(r=>r.baseline.switches[1]?r.y:0)),augmented:summarize(s.map(r=>r.augmented.switches[1]?r.y:0))};
 };
 console.log(JSON.stringify({cfg,cells:cells.map(({train,test,...c})=>c),added:aug.train.length-baseline.train.length,
  lock:baseline.best,phases:{opening:summarizePhase('opening'),midgame:summarizePhase('midgame')},results,train:fresh,test:tested}));
}
