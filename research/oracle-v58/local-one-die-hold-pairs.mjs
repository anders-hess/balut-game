import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {choose,phase} from './local-choice-quota-model.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={tail:7,select:12,test:20,workers:8,rootBase:920401000,suffixBase:920501000,n:12,gate:.10};
const den=6n*7776n**BigInt(3*cfg.tail);
const bp=n=>Number(n)/Number(den);
const faces=[1,2,3,4,5,6];
function plan(p,a,guide){
  if(p.rollsRemaining!==1||a.type!=='REROLL'||a.held.length!==4)return null;
  const holds=[...new Map(p.currentDice.map((_,j)=>{
    const held=p.currentDice.filter((_,k)=>j!==k).sort((a,b)=>a-b);
    return [held.join(''),{type:'REROLL',held}];
  })).values()];
  const ranked=holds.map(h=>{
    const value=faces.reduce((s,f)=>s+guide({...p,currentDice:[...h.held,f],rollsRemaining:0}).bpiv,0)/6;
    return {h,value};
  }).sort((a,b)=>b.value-a.value);
  const aID=actionId(a),reference=ranked.find(x=>actionId(x.h)===aID);
  assert(reference&&ranked[0].value<=reference.value+1e-10);
  const other=ranked.find(x=>actionId(x.h)!==aID);
  return other?{b:other.h,v1Gap:reference.value-other.value}:null;
}
function first(seed,h,guide){
  const stream=fairRollStream(seed);
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let turn=0;turn<14;turn++){
    let currentDice=stream[turn][0];
    for(let n=0;n<3;n++){
      const p={scorecard,currentDice,rollsRemaining:2-n,turnsRemaining:28-turn},a=guide(p);
      if(phase(p.turnsRemaining)===h){
        const f=plan(p,a,guide);
        if(f)return {seed,h,p,a,...f};
      }
      if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,a);break;}
      assert.equal(a.type,'REROLL');assert(n<2);
      currentDice=applyReroll(currentDice,a.held,stream[turn][n+1]);
    }
  }
  return null;
}
function roots(){
  const {guide}=cachedV1Guide(),out=[];
  for(const h of [0,1]){
    let count=0;
    for(let k=0;k<1024&&count<cfg.n;k++){
      const r=first(cfg.rootBase+2*k+h,h,guide);
      if(r){out.push({...r,i:out.length});count++;}
    }
    assert.equal(count,cfg.n);
  }
  return out;
}
function audit(bin,input){
  const {guide}=cachedV1Guide(512);
  const continuation=p=>{
    const a=guide(p);
    return a.type==='SCORE_NOW'&&phase(p.turnsRemaining)>=0?choose(p,a,0):a;
  };
  return input.map(r=>{
    const cards=new Map(),seq=[],t=28-r.p.turnsRemaining;
    for(let j=0;j<cfg.select+cfg.test;j++){
      const stream=fairRollStream(cfg.suffixBase+64*r.i+j);
      for(const a of [r.a,r.b])for(const f of faces){
        stream[t][2]=Array(5).fill(f);
        const card=suffixBoundary(r.p,a,stream,cfg.tail,continuation);
        const k=JSON.stringify(card);
        if(!cards.has(k))cards.set(k,{card,i:cards.size});
        seq.push(cards.get(k).i);
      }
    }
    const input=[...cards.values()].map(x=>x.card);
    const ans=boundaryBatchValues(bin,input,cfg.tail,{mode:'shared',cap:100000});
    assert.equal(ans.denominator*6n,den);
    assert.deepEqual(ans.numerators.slice(0,2),
      boundaryBatchValues(bin,input.slice(0,2),cfg.tail,{mode:'cold',cap:100000}).numerators);
    const gaps=Array.from({length:cfg.select+cfg.test},(_,j)=>{
      let sum=0n;
      for(let f=0;f<6;f++)sum+=ans.numerators[seq[12*j+6+f]]-ans.numerators[seq[12*j+f]];
      return sum;
    });
    const [select,test]=[gaps.slice(0,cfg.select),gaps.slice(cfg.select)].map(g=>{
      const sum=g.reduce((a,b)=>a+b,0n);
      const s=summarize(g.map(bp));
      assert(Math.abs(bp(sum)/g.length-s.mean)<1e-12);
      return {...s,sum:String(sum)};
    });
    return {...r,select,test,switch:select.mean>=cfg.gate,endpoints:cards.size};
  });
}
if(!isMainThread)parentPort.postMessage(audit(...workerData));
else{
  assert(process.argv[2]&&cfg.select+cfg.test<=64&&cfg.rootBase+2048<cfg.suffixBase);
  const input=roots();
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[process.argv[2],input.filter((_,i)=>i%cfg.workers===w)]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flat().sort((a,b)=>a.i-b.i);
  assert.deepEqual(rows.map(x=>x.seed),input.map(x=>x.seed));
  const summary=[0,1].map(h=>{
    const g=rows.filter(r=>r.h===h),selected=g.filter(r=>r.switch);
    return {h,roots:g.length,selected:selected.length,positive:selected.filter(x=>x.test.mean>0).length,
      forced:summarize(g.map(r=>r.test.mean)),gated:summarize(g.map(r=>r.switch?r.test.mean:0)),
      worst:g.filter(r=>r.switch).sort((a,b)=>a.test.mean-b.test.mean).slice(0,2).map(r=>r.i)};
  });
  console.log(JSON.stringify({cfg,denominator:String(den),summary},null,2).slice(0,-2)+',\n  "rows":[\n'+rows.map(x=>'    '+JSON.stringify(x)).join(',\n')+'\n  ]\n}');
}
