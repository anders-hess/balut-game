import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {applyScore,suffixBoundary} from './rollout-screen.mjs';
import {choose,phase} from './local-choice-quota-model.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={tail:7,select:8,test:16,workers:8,rootBase:920601000,suffixBase:920701000,n:8,gate:.10};
const den=36n*7776n**BigInt(3*cfg.tail);
const bp=n=>Number(n)/Number(den);
const faces=[1,2,3,4,5,6];
const outcomes=held=>held.length===4?faces.map(f=>[f]):faces.flatMap(f=>faces.map(g=>[f,g]));
function rankValue(p,h,guide){
  const o=outcomes(h.held);
  return o.reduce((s,f)=>s+guide({...p,currentDice:[...h.held,...f],rollsRemaining:0}).bpiv,0)/o.length;
}
function plan(p,a,guide,count){
  if(p.rollsRemaining!==1||a.type!=='REROLL'||5-a.held.length!==count)return null;
  const holds=new Map();
  for(let m=0;m<32;m++){
    const held=p.currentDice.filter((_,k)=>m&(1<<k)).sort((a,b)=>a-b);
    if(held.length===2+count)holds.set(held.join(''),{type:'REROLL',held});
  }
  const ranked=[...holds.values()].map(h=>({h,value:rankValue(p,h,guide)})).sort((a,b)=>b.value-a.value);
  const reference=rankValue(p,a,guide);
  assert(ranked[0].value<=reference+1e-10);
  return {b:ranked[0].h,v1Gap:reference-ranked[0].value,count};
}
function first(seed,h,guide,count){
  const stream=fairRollStream(seed);
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let turn=0;turn<14;turn++){
    let currentDice=stream[turn][0];
    for(let n=0;n<3;n++){
      const p={scorecard,currentDice,rollsRemaining:2-n,turnsRemaining:28-turn},a=guide(p);
      if(phase(p.turnsRemaining)===h){
        const f=plan(p,a,guide,count);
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
  for(const h of [0,1])for(const count of [1,2]){
    let found=0;
    for(let k=0;k<1024&&found<cfg.n;k++){
      const r=first(cfg.rootBase+4*k+2*h+count-1,h,guide,count);
      if(r){out.push({...r,i:out.length});found++;}
    }
    assert.equal(found,cfg.n);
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
    const cards=new Map(),seq=[];
    const branches=[r.a,r.b].map(a=>outcomes(a.held).map(f=>{
      const p={...r.p,currentDice:[...a.held,...f],rollsRemaining:0};
      const score=continuation(p);
      assert.equal(score.type,'SCORE_NOW');
      return {p,score};
    }));
    assert.equal(branches[0].length*branches[1].length,216);
    for(let j=0;j<cfg.select+cfg.test;j++){
      const stream=fairRollStream(cfg.suffixBase+64*r.i+j);
      seq.push(branches.map(arm=>arm.map(({p,score})=>{
        const card=suffixBoundary(p,score,stream,cfg.tail,continuation);
        const k=JSON.stringify(card);
        if(!cards.has(k))cards.set(k,{card,i:cards.size});
        return cards.get(k).i;
      })));
    }
    const input=[...cards.values()].map(x=>x.card);
    const ans=boundaryBatchValues(bin,input,cfg.tail,{mode:'shared',cap:100000});
    assert.equal(ans.denominator*36n,den);
    assert.deepEqual(ans.numerators.slice(0,2),
      boundaryBatchValues(bin,input.slice(0,2),cfg.tail,{mode:'cold',cap:100000}).numerators);
    const gaps=seq.map(([a,b])=>{
      const weighted=ix=>ix.reduce((s,i)=>s+ans.numerators[i],0n)*BigInt(36/ix.length);
      return weighted(b)-weighted(a);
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
  assert(process.argv[2]&&cfg.select+cfg.test<=64&&cfg.rootBase+4096<cfg.suffixBase);
  const input=roots();
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[process.argv[2],input.filter((_,i)=>i%cfg.workers===w)]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flat().sort((a,b)=>a.i-b.i);
  assert.deepEqual(rows.map(x=>x.seed),input.map(x=>x.seed));
  const summary=[0,1].flatMap(h=>[1,2].map(count=>{
    const g=rows.filter(r=>r.h===h&&r.count===count),selected=g.filter(r=>r.switch);
    return {h,count,roots:g.length,selected:selected.length,positive:selected.filter(x=>x.test.mean>0).length,
      forced:summarize(g.map(r=>r.test.mean)),gated:summarize(g.map(r=>r.switch?r.test.mean:0)),
      worst:g.filter(r=>r.switch).sort((a,b)=>a.test.mean-b.test.mean).slice(0,2).map(r=>r.i)};
  }));
  console.log(JSON.stringify({cfg,denominator:String(den),summary},null,2).slice(0,-2)+',\n  "rows":[\n'+rows.map(x=>'    '+JSON.stringify(x)).join(',\n')+'\n  ]\n}');
}
