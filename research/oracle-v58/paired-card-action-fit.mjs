import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isMainThread,Worker,workerData,parentPort} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {DIST,uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {applyScore,suffixBoundary,actionId} from './rollout-screen.mjs';
import {predict,delta,trainRidge} from './afterstate-score-model.mjs';
import {mix,frozen,cardFeatures} from './paired-card-value.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={prefixBase:938201000,prefixGames:512,suffixBase:938301000,train:9,test:6,paths:32,tail:7,workers:8,margin:.05,ridge:.25};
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
      const x=cardFeatures(card);
      stops.set(key,{next,x,q:predict(model,x)});
    }
    return stops.get(key);
  }
  const stop=evaluate(p.currentDice);
  const a=frozen(p,guide);
  const holds=uniqueSubsets(p.currentDice).filter(h=>h.length<5);
  const options=[{action:stop.next,q:stop.q,x:stop.x}];
  for(const held of holds){
    const pattern=applyReroll(p.currentDice,held,[0,0,0,0,0]);
    let q=0,sum=0; const x=stop.x.map(()=>0);
    for(const {values,prob} of DIST[5-held.length]){
      const weight=Math.round(D*prob);
      assert(Math.abs(weight/D-prob)<1e-14);
      let i=0;
      const leaf=evaluate(pattern.map(x=>x||values[i++]));
      q+=weight*leaf.q;sum+=weight;
      for(let j=0;j<x.length;j++)x[j]+=weight*leaf.x[j];
    }
    assert.equal(sum,D);
    const v=x.map(v=>v/D);
    assert(Math.abs(predict(model,v)-q/D)<1e-10);
    options.push({action:{type:'REROLL',held},q:q/D,x:v});
  }
  // Score policy is frozen in both arms. V1 controls timing and hold selection only.
  const baseline=options.find(x=>actionId(x.action)===actionId(a));
  assert(baseline);
  return {baseline,options};
}
const kinds=['hold','timing'];
function collect(){
  const {guide}=cachedV1Guide(512),out=[],seen=new Set(),counts={};
  for(let i=0;i<cfg.prefixGames;i++){
    const seed=cfg.prefixBase+i,phase=phases[mix(seed^0x77255)&1];
    const split=mix(seed^0x289a6)%5<3?'train':'test';
    const kind=kinds[mix(seed^0x247975)&1];
    const k=[phase,kind,split].join(':'),limit=cfg[split];
    if((counts[k]??0)>=limit)continue;
    const seq=fairRollStream(seed),choices=[];
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    for(let t=0;t<=16;t++){
      const turnsRemaining=28-t;let currentDice=seq[t][0];
      for(let j=0;j<3;j++){
        const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining};
        const a=frozen(p,guide);
        if(j===1&&t>0&&band(turnsRemaining)===phase&&(kind==='timing'||a.type==='REROLL'))choices.push(p);
        if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,a);break;}
        assert(j<2);
        currentDice=applyReroll(currentDice,a.held,seq[t][j+1]);
      }
    }
    for(const p of choices.sort((a,b)=>mix(seed+a.turnsRemaining)-mix(seed+b.turnsRemaining))){
      const key=CATEGORIES.map(c=>p.scorecard[c].map(x=>x??-1).sort((a,b)=>a-b).join(',')).join('|');
      if(seen.has(key))continue;
      const {baseline,options}=rank(p,guide);
      const candidates=options.filter(o=>o!==baseline&&((o.action.type===baseline.action.type)===(kind==='hold')))
        .sort((a,b)=>b.q-a.q).slice(0,3);
      assert(candidates.length);
      const best=candidates[mix(seed^0xbba7f)%candidates.length];
      seen.add(key);counts[k]=(counts[k]??0)+1;
      const x=delta(best.x,baseline.x);
      assert(Math.abs(predict(model,x)-(best.q-baseline.q))<1e-10);
      out.push({seed,phase,kind,split,p,baseline:{action:baseline.action},best:{action:best.action},x,i:out.length});
      break;
    }
  }
  for(const phase of phases)for(const kind of kinds)for(const split of ['train','test'])
    assert.equal(counts[[phase,kind,split].join(':')],cfg[split]);
  return {out,counts};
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
function scoreRows(training){
  const old=JSON.parse(readFileSync(new URL('./paired-card-value-'+(training?'train':'test')+'.json',import.meta.url)));
  return old.map(r=>{
    const f=a=>cardFeatures(applyScore(r.p.scorecard,r.p.currentDice,a));
    return {seed:r.seed,phase:r.phase,kind:'score',x:delta(f(r.other),f(r.base)),ref:r.y};
  });
}
function evaluate(assembled){
  const train=assembled.filter(r=>r.split==='train'),test=assembled.filter(r=>r.split==='test');
  const scores=scoreRows(true),scoreTest=scoreRows(false);
  const dataset=(z,weight)=>z.map(({x,ref})=>({x,y:ref.mean,w:weight/z.length}));
  const hold=trainRidge(dataset(train,1),cfg.ridge);
  const joint=trainRidge([...dataset(train,1),...dataset(scores,1)],cfg.ridge);
  const methods={prior:model,hold,joint};
  function result(z,baseline){
    const val={n:z.length,actual:summarize(z.map(r=>r.ref.mean)),methods:{}};
    for(const [key,model] of Object.entries(methods)){
      const pp=z.map(r=>predict(model,r.x));
      const lift=z.map((r,i)=>(pp[i]>=cfg.margin?1:0)*r.ref.mean);
      const old=z.map(r=>predict(baseline,r.x));
      val.methods[key]={rmse:Math.sqrt(z.reduce((s,r,i)=>s+(pp[i]-r.ref.mean)**2,0)/z.length),
        pairedMseGain:summarize(z.map((r,i)=>(old[i]-r.ref.mean)**2-(pp[i]-r.ref.mean)**2)),
        switches:pp.filter(p=>p>=cfg.margin).length,chosen:summarize(lift),
        losses:z.filter((r,i)=>pp[i]>=cfg.margin&&r.ref.approx95?.[1]<0).map(r=>[r.seed,r.ref.mean]),
        pairedLift:summarize(z.map((r,i)=>lift[i]-(old[i]>=cfg.margin?r.ref.mean:0)))};
    }
    return val;
  }
  return {methods,comparisons:{
    all:result(test,model),
    opening:result(test.filter(r=>r.phase==='opening'),model),
    midgame:result(test.filter(r=>r.phase==='midgame'),model),
    hold:result(test.filter(r=>r.kind==='hold'),model),
    timing:result(test.filter(r=>r.kind==='timing'),model),
    oldScoreHoldout:result(scoreTest,model)}};
}
if(!isMainThread)parentPort.postMessage(audit(workerData.bin,workerData.roots));
else if(process.argv[2]==='--refit'){
  const source=JSON.parse(readFileSync(process.argv[3],'utf8'));
  const measured=source.measured??process.argv.slice(4).flatMap(f=>JSON.parse(readFileSync(f,'utf8')));
  assert.equal(measured.length,(cfg.train+cfg.test)*phases.length*kinds.length);
  console.log(JSON.stringify({cfg,counts:source.counts,...evaluate(measured),measured}));
}else{
  const bin=process.argv[2];assert(bin);
  const {out:roots,counts}=collect();
  console.error(JSON.stringify({scanned:roots.length,counts}));
  const blocks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{bin,roots:roots.filter(r=>r.i%cfg.workers===w)}});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const measured=blocks.flat().sort((a,b)=>a.i-b.i);assert.equal(measured.length,roots.length);
  console.log(JSON.stringify({cfg,counts,...evaluate(measured),measured}));
}
