import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {choose,phase} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={tail:7,paths:128,workers:8,rootBase:921501000,suffixBase:921601000,randomPerPhase:8};
const den=7776n**BigInt(3*cfg.tail);
const bp=n=>Number(n)/Number(den);
const load=f=>JSON.parse(readFileSync(new URL(f,import.meta.url)));
const solo=load('./local-slot-option-replication-results.json').flexible;
const joint=load('./local-joint-score-games-results.json');
function first(seed,h,guide,withChoice=false){
  const stream=fairRollStream(seed);
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let turn=0;turn<14;turn++){
    let currentDice=stream[turn][0];
    for(let n=0;n<3;n++){
      const p={scorecard,currentDice,rollsRemaining:2-n,turnsRemaining:28-turn};
      const a=guide(p);
      if(a.type==='SCORE_NOW'){
        const band=phase(p.turnsRemaining);
        let b=a;
        if(withChoice&&band!==-1){
          const c=choose(p,a,0);
          assert.equal(actionId(c),actionId(a),'archived joint action must be first and uncontested by Choice');
        }
        if(band===h)b=slotOption(p,a,true);
        if(actionId(a)!==actionId(b))return {seed,h,p,a,b};
        scorecard=applyScore(scorecard,currentDice,a);break;
      }
      assert.equal(a.type,'REROLL');assert(n<2);
      currentDice=applyReroll(currentDice,a.held,stream[turn][n+1]);
    }
  }
  return null;
}
function roots(){
  const {guide}=cachedV1Guide(),out=[];
  for(const [h,m] of ['opening','midgame'].entries()){
    const severe=solo.summary[m].worst.filter(x=>x.switches.length===1).map(x=>({...x,source:'numbers'}));
    if(h===1){
      const recorded=joint.summary['combined/joint'].worst.find(x=>x.seed===921403580);
      assert.equal(recorded.switches.length,1);
      severe.push({...recorded,source:'joint'});
    }
    assert.equal(severe.length,3);
    for(const x of severe){
      const r=first(x.seed,h,guide,x.source==='joint');
      assert.deepEqual([r.p.turnsRemaining,actionId(r.a),actionId(r.b)],x.switches[0]);
      out.push({...r,class:'severe',archiveGap:x.gap,source:x.source});
    }
    let count=0;
    for(let k=0;k<1024&&count<cfg.randomPerPhase;k++){
      const r=first(cfg.rootBase+2*k+h,h,guide);
      if(r){out.push({...r,class:'natural',archiveGap:null});count++;}
    }
    assert.equal(count,cfg.randomPerPhase);
  }
  assert(joint.cfg.base+joint.cfg.games<cfg.rootBase&&cfg.rootBase+2048<cfg.suffixBase);
  assert.equal(new Set(out.map(r=>r.seed)).size,out.length);
  return out.map((r,i)=>({...r,i}));
}
function audit(bin,input){
  const {guide}=cachedV1Guide(512);
  return input.map(r=>{
    const cards=[];
    for(let j=0;j<cfg.paths;j++){
      const stream=fairRollStream(cfg.suffixBase+256*r.i+j);
      for(const a of [r.a,r.b])cards.push(suffixBoundary(r.p,a,stream,cfg.tail,guide));
    }
    const ans=boundaryBatchValues(bin,cards,cfg.tail,{mode:'shared',cap:100000});
    assert.equal(ans.denominator,den);
    const cold=boundaryBatchValues(bin,cards.slice(0,2),cfg.tail,{mode:'cold',cap:100000});
    assert.deepEqual(ans.numerators.slice(0,2),cold.numerators);
    const gaps=Array.from({length:cfg.paths},(_,j)=>ans.numerators[2*j+1]-ans.numerators[2*j]);
    const summaries=[gaps,gaps.slice(0,cfg.paths/2),gaps.slice(cfg.paths/2)].map(g=>{
      const sum=g.reduce((a,b)=>a+b,0n);
      const s=summarize(g.map(bp));
      assert(Math.abs(bp(sum)/g.length-s.mean)<1e-12);
      return {...s,sum:String(sum)};
    });
    const [all,left,right]=summaries;
    return {...r,all,left,right,negative:gaps.filter(g=>g<0n).length,endpoints:cards.length};
  });
}
if(!isMainThread)parentPort.postMessage(audit(...workerData));
else{
  assert(process.argv[2]&&cfg.paths===128);
  const input=roots();
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[process.argv[2],input.filter((_,i)=>i%cfg.workers===w)]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flat().sort((a,b)=>a.i-b.i);
  assert.deepEqual(rows.map(x=>x.seed),input.map(x=>x.seed));
  const summary=[0,1].flatMap(h=>['severe','natural'].map(c=>{
    const g=rows.filter(r=>r.h===h&&r.class===c);
    return {h,class:c,roots:g.length,mean:summarize(g.map(r=>r.all.mean)),
      positive:g.filter(r=>r.all.mean>0).length,
      definitelyNegative:g.filter(r=>r.all.approx95?.[1]<0).map(r=>r.i)};
  }));
  console.log(JSON.stringify({cfg,denominator:String(den),summary},null,2).slice(0,-2)+',\n  "rows":[\n'+rows.map(x=>'    '+JSON.stringify(x)).join(',\n')+'\n  ]\n}');
}
