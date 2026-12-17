import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isMainThread,Worker,workerData,parentPort} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {DIST,uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {applyScore,suffixBoundary,actionId} from './rollout-screen.mjs';
import {predict} from './afterstate-score-model.mjs';
import {mix,frozen,cardFeatures} from './paired-card-value.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={prefixBase:938001000,suffixBase:938101000,perPhase:96,maxAudit:16,paths:24,tail:7,workers:8,margin:.05};
const model=JSON.parse(readFileSync(new URL('./paired-card-value-results.json',import.meta.url))).models.shared;
const band=t=>t>=22?'opening':'midgame';
const phases=['opening','midgame'],D=7776;

function rank(p,guide){
  const stops=new Map();
  function evaluate(dice){
    const key=dice.slice().sort((a,b)=>a-b).join('');
    if(!stops.has(key)){
      const pp={...p,rollsRemaining:0,currentDice:dice};
      const next=frozen(pp,guide);
      const card=applyScore(pp.scorecard,dice,next);
      stops.set(key,{next,q:predict(model,cardFeatures(card))});
    }
    return stops.get(key);
  }
  const stop=evaluate(p.currentDice);
  const a=frozen(p,guide);
  const holds=uniqueSubsets(p.currentDice).filter(h=>h.length<5);
  const options=[{action:stop.next,q:stop.q}];
  for(const held of holds){
    const pattern=applyReroll(p.currentDice,held,[0,0,0,0,0]);
    let q=0,sum=0;
    for(const {values,prob} of DIST[5-held.length]){
      const weight=Math.round(D*prob);
      assert(Math.abs(weight/D-prob)<1e-14);
      let i=0;
      q+=weight*evaluate(pattern.map(x=>x||values[i++])).q;sum+=weight;
    }
    assert.equal(sum,D);
    options.push({action:{type:'REROLL',held},q:q/D});
  }
  // Score policy is frozen in both arms. V1 controls timing and hold selection only.
  const baseline=options.find(x=>actionId(x.action)===actionId(a));
  assert(baseline);
  const best=options.reduce((a,b)=>b.q>a.q+1e-10?b:a,baseline);
  const gap=best.q-baseline.q, triggered=gap>=cfg.margin;
  return {baseline,best,gap,triggered,holds:holds.length,
    kind:best.action.type===baseline.action.type?'hold':baseline.action.type==='REROLL'?'stop':'reroll'};
}
function collect(){
  const {guide}=cachedV1Guide(512),out=[],seen=new Set(),counts={opening:0,midgame:0};
  for(let i=0;Math.min(...Object.values(counts))<cfg.perPhase&&i<1000;i++){
    const seed=cfg.prefixBase+i,phase=phases[mix(seed^0x77255)&1];
    if(counts[phase]>=cfg.perPhase)continue;
    const seq=fairRollStream(seed),choices=[];
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    for(let t=0;t<=16;t++){
      const turnsRemaining=28-t;let currentDice=seq[t][0];
      for(let j=0;j<3;j++){
        const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining};
        if(j===1&&t>0&&band(turnsRemaining)===phase)choices.push(p);
        const a=frozen(p,guide);
        if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,a);break;}
        assert(j<2);
        currentDice=applyReroll(currentDice,a.held,seq[t][j+1]);
      }
    }
    for(const p of choices.sort((a,b)=>mix(seed+a.turnsRemaining)-mix(seed+b.turnsRemaining))){
      const key=CATEGORIES.map(c=>p.scorecard[c].map(x=>x??-1).sort((a,b)=>a-b).join(',')).join('|');
      if(seen.has(key))continue;
      seen.add(key);counts[phase]++;
      out.push({seed,phase,p,...rank(p,guide)});
      break;
    }
  }
  assert(phases.every(x=>counts[x]===cfg.perPhase));
  return out;
}
function audit(bin,roots){
 const {guide}=cachedV1Guide(512),play=p=>frozen(p,guide),den=7776n**BigInt(3*cfg.tail);
 return roots.map(r=>{
   const known=new Map(),deck=[],indices=[];
   for(let j=0;j<cfg.paths;j++){
     const seq=fairRollStream(cfg.suffixBase+r.i*cfg.paths+j);
     indices.push([r.baseline.action,r.best.action].map(a=>{
       const c=suffixBoundary(r.p,a,seq,cfg.tail,play),k=JSON.stringify(c);
       if(!known.has(k)){known.set(k,deck.length);deck.push(c);}
       return known.get(k);
     }));
   }
   const ex=boundaryBatchValues(bin,deck,7,{mode:'shared',cap:100000,timeout:180000});
   assert.equal(ex.denominator,den);
   if(r.i%7===0){
     const cold=boundaryBatchValues(bin,deck.slice(0,1),7,{mode:'cold',cap:100000});
     assert.equal(cold.numerators[0],ex.numerators[0]);
   }
   const path=indices.map(([a,b])=>Number(ex.numerators[b]-ex.numerators[a])/Number(den));
   return {...r,ref:summarize(path),endpoints:deck.length,path};
 });
}
if(!isMainThread)parentPort.postMessage(audit(workerData.bin,workerData.roots));
else{
  const bin=process.argv[2];assert(bin);
  const roots=collect();
  const shortlist=phases.flatMap(h=>roots.filter(r=>r.phase===h&&r.triggered)
    .sort((a,b)=>mix(a.seed^0xad33)-mix(b.seed^0xad33)).slice(0,cfg.maxAudit)).map((r,i)=>({...r,i}));
  console.error(JSON.stringify({scanned:roots.length,triggers:roots.filter(r=>r.triggered).length,shortlist:shortlist.length}));
  const blocks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{bin,roots:shortlist.filter(r=>r.i%cfg.workers===w)}});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const measured=blocks.flat().sort((a,b)=>a.i-b.i);assert.equal(measured.length,shortlist.length);
  const summary=Object.fromEntries(['all',...phases].map(h=>{
    const pool=roots.filter(r=>h==='all'||r.phase===h),r=measured.filter(r=>h==='all'||r.phase===h);
    return [h,{n:pool.length,changed:pool.filter(x=>x.triggered).length,audited:r.length,
      delta:r.length?summarize(r.map(x=>x.ref.mean)):null,pred:r.length?summarize(r.map(x=>x.gap)):null,
      changes:Object.fromEntries(['hold','stop','reroll'].map(k=>[k,r.filter(x=>x.kind===k).length])),
      losses:r.filter(x=>x.ref.approx95?.[1]<0).map(x=>[x.seed,x.kind,x.ref.mean])}];
  }));
  console.log(JSON.stringify({cfg,summary,measured,screen:roots.map(({seed,phase,p,gap,triggered,kind,holds})=>({seed,phase,t:p.turnsRemaining,gap,triggered,kind,holds}))}));
}
