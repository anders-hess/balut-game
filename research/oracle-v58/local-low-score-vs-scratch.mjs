import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {applyScore,suffixBoundary} from './rollout-screen.mjs';
import {choose,phase} from './local-choice-quota-model.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={tail:7,select:16,test:32,workers:8,rootBase:920801000,suffixBase:920901000,n:12,low:12,gate:.10};
const den=7776n**BigInt(3*cfg.tail);
const bp=n=>Number(n)/Number(den);
const maximum={fours:20,fives:25,sixes:30,choice:30};
function rowCeiling(c,row){
  const r=BIG_POINT_RULES[c];
  const empty=row.filter(x=>x===null).length;
  if(r.type==='sum')return row.reduce((s,n)=>s+(n??0),0)+empty*maximum[c]>=r.threshold?r.points:0;
  if(r.type==='filled')return row.includes(0)?0:r.points;
  assert.equal(r.type,'perBalut');
  return (empty+row.filter(x=>x>0).length)*r.points;
}
function plan(p,a,direction){
  if(a.type!=='SCORE_NOW'||(direction===0?a.smallPoints!==0:a.smallPoints<=0||a.smallPoints>cfg.low))return null;
  const opts=CATEGORIES.filter(c=>p.scorecard[c].includes(null)).map(category=>{
    const {smallPoints,bpiv}=bpivScoreNow(category,p.currentDice,p.scorecard,p.turnsRemaining);
    const b={type:'SCORE_NOW',category,smallPoints,bpiv};
    const card=applyScore(p.scorecard,p.currentDice,b);
    const ceilingLoss=rowCeiling(category,p.scorecard[category])-rowCeiling(category,card[category]);
    assert(ceilingLoss>=0);
    return {b,ceilingLoss};
  });
  const aLoss=opts.find(o=>o.b.category===a.category).ceilingLoss;
  const ranked=opts.filter(({b,ceilingLoss})=>direction===0?b.smallPoints>0&&b.smallPoints<=cfg.low:b.smallPoints===0&&ceilingLoss===0);
  ranked.sort((x,y)=>x.ceilingLoss-y.ceilingLoss||y.b.bpiv-x.b.bpiv);
  if(!ranked.length)return null;
  return {...ranked[0],aLoss,direction};
}
function first(seed,h,guide,direction){
  const stream=fairRollStream(seed);
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let turn=0;turn<14;turn++){
    let currentDice=stream[turn][0];
    for(let n=0;n<3;n++){
      const p={scorecard,currentDice,rollsRemaining:2-n,turnsRemaining:28-turn},a=guide(p);
      if(phase(p.turnsRemaining)===h){
        const f=plan(p,a,direction);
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
  for(const h of [0,1])for(const direction of [0,1]){
    let found=0;
    for(let k=0;k<1024&&found<cfg.n;k++){
      const r=first(cfg.rootBase+4*k+2*h+direction,h,guide,direction);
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
    for(let j=0;j<cfg.select+cfg.test;j++){
      const stream=fairRollStream(cfg.suffixBase+64*r.i+j);
      seq.push([r.a,r.b].map(action=>{
        const card=suffixBoundary(r.p,action,stream,cfg.tail,continuation);
        const k=JSON.stringify(card);
        if(!cards.has(k))cards.set(k,{card,i:cards.size});
        return cards.get(k).i;
      }));
    }
    const input=[...cards.values()].map(x=>x.card);
    const ans=boundaryBatchValues(bin,input,cfg.tail,{mode:'shared',cap:100000});
    assert.equal(ans.denominator,den);
    assert.deepEqual(ans.numerators.slice(0,2),
      boundaryBatchValues(bin,input.slice(0,2),cfg.tail,{mode:'cold',cap:100000}).numerators);
    const gaps=seq.map(([a,b])=>ans.numerators[b]-ans.numerators[a]);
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
  const summary=[0,1].flatMap(h=>[0,1].map(direction=>{
    const g=rows.filter(r=>r.h===h&&r.direction===direction),selected=g.filter(r=>r.switch);
    return {h,direction,roots:g.length,selected:selected.length,positive:selected.filter(x=>x.test.mean>0).length,
      forced:summarize(g.map(r=>r.test.mean)),gated:summarize(g.map(r=>r.switch?r.test.mean:0)),
      worst:g.filter(r=>r.switch).sort((a,b)=>a.test.mean-b.test.mean).slice(0,2).map(r=>r.i)};
  }));
  console.log(JSON.stringify({cfg,denominator:String(den),summary},null,2).slice(0,-2)+',\n  "rows":[\n'+rows.map(x=>'    '+JSON.stringify(x)).join(',\n')+'\n  ]\n}');
}
