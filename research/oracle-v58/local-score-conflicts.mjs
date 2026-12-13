import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {choose,phase} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={tail:7,paths:96,workers:8,rootsPerPhase:12,rootBase:921701000,rootBudget:12000,suffixBase:921801000};
const den=7776n**BigInt(3*cfg.tail);
const bp=n=>Number(n)/Number(den);
function replay(seed,h,guide){
  const stream=fairRollStream(seed);
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const history=[];
  for(let turn=0;turn<14;turn++){
    const turnsRemaining=28-turn;
    if(turnsRemaining<(h===0?22:15))break;
    let currentDice=stream[turn][0];
    for(let n=0;n<3;n++){
      const p={scorecard,currentDice,rollsRemaining:2-n,turnsRemaining};
      const a=guide(p);
      if(a.type==='SCORE_NOW'){
        const band=phase(turnsRemaining);
        let b=a;
        if(band!==-1){
          const c=choose(p,a,0),d=slotOption(p,a,true);
          const [k,l,m]=[a,c,d].map(actionId);
          if(band===h&&l!==k&&m!==k){
            assert.notEqual(l,m);
            assert.equal(c.category,'choice');
            assert(/^(fours|fives|sixes)$/.test(d.category));
            assert([a,c,d].every(x=>x.type==='SCORE_NOW'&&x.smallPoints>0));
            return {seed,h,p,actions:[a,c,d],history};
          }
          b=l!==k?c:d;
          if(actionId(b)!==k)history.push([turnsRemaining,k,actionId(b)]);
        }
        scorecard=applyScore(scorecard,currentDice,b);
        break;
      }
      assert.equal(a.type,'REROLL');assert(n<2);
      currentDice=applyReroll(currentDice,a.held,stream[turn][n+1]);
    }
  }
  return null;
}
function collect(){
  const {guide}=cachedV1Guide(512),roots=[],scanned=[];
  for(let h=0;h<2;h++){
    let count=0,i=0;
    for(;i<cfg.rootBudget&&count<cfg.rootsPerPhase;i++){
      const r=replay(cfg.rootBase+2*i+h,h,guide);
      if(r){roots.push(r);count++;}
    }
    assert.equal(count,cfg.rootsPerPhase,'too few independently triggered dual nominations');
    scanned.push(i);
  }
  assert(cfg.rootBase>921601000+256*22&&cfg.rootBase+2*cfg.rootBudget<cfg.suffixBase);
  assert.equal(new Set(roots.map(r=>r.seed)).size,roots.length);
  return {scanned,roots:roots.map((x,i)=>({...x,i}))};
}
const contrasts={choiceVsV1:[1,0],numberVsV1:[2,0],numberVsChoice:[2,1]};
function audit(bin,input){
  const {guide}=cachedV1Guide(512);
  return input.map(r=>{
    const cards=[];
    for(let j=0;j<cfg.paths;j++){
      const stream=fairRollStream(cfg.suffixBase+128*r.i+j);
      for(const a of r.actions)cards.push(suffixBoundary(r.p,a,stream,cfg.tail,guide));
    }
    const ex=boundaryBatchValues(bin,cards,cfg.tail,{mode:'shared',cap:100000,timeout:140000});
    const cold=boundaryBatchValues(bin,cards.slice(0,3),cfg.tail,{mode:'cold',cap:100000});
    assert.equal(ex.denominator,den);
    assert.deepEqual(ex.numerators.slice(0,3),cold.numerators);
    const estimates=Object.fromEntries(Object.entries(contrasts).map(([k,[a,b]])=>{
      const g=Array.from({length:cfg.paths},(_,i)=>ex.numerators[3*i+a]-ex.numerators[3*i+b]);
      const n=g.length/2, sum=g.reduce((s,d)=>s+d,0n);
      const full=summarize(g.map(bp));
      assert(Math.abs(full.mean-bp(sum)/g.length)<1e-12);
      return [k,{...full,sum:String(sum),half:[g.slice(0,n),g.slice(n)].map(v=>summarize(v.map(bp)).mean)}];
    }));
    assert(Math.abs(estimates.numberVsV1.mean-estimates.choiceVsV1.mean-estimates.numberVsChoice.mean)<1e-12);
    return {...r,estimates,endpoints:cards.length};
  });
}
if(!isMainThread)parentPort.postMessage(audit(...workerData));
else{
  assert(process.argv[2]);
  const {roots,scanned}=collect();
  const batches=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[process.argv[2],roots.filter((_,i)=>i%cfg.workers===w)]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=batches.flat().sort((a,b)=>a.i-b.i);
  assert.deepEqual(rows.map(x=>x.seed),roots.map(x=>x.seed));
  const summary=Object.fromEntries(['opening','midgame','balanced'].map((m,h)=>{
    const g=rows.filter(r=>h===2||r.h===h);
    return [m,{roots:g.length,byContrast:Object.fromEntries(Object.keys(contrasts).map(k=>{
      const samples=g.map(r=>r.estimates[k]);const means=samples.map(v=>v.mean);
      return [k,{...summarize(means),positive:means.filter(v=>v>0).length,
        resolvedPositive:samples.filter(v=>v.approx95?.[0]>0).length,
        resolvedNegative:samples.filter(v=>v.approx95?.[1]<0).length}];
    }))}];
  }));
  console.log(JSON.stringify({cfg,denominator:String(den),scanned,summary},null,2).slice(0,-2)+',\n  "rows":[\n'+rows.map(x=>'    '+JSON.stringify(x)).join(',\n')+'\n  ]\n}');
}
