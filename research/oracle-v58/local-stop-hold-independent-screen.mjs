import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {DIST,uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {cachedV1Guide,firstRollControl} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {expanded,band} from './local-two-roll-zero-risk.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const useCV=process.env.ORACLE_NEXT_ROLL_CONTROL==='1';
const cfg={tail:7,workers:8,rootsPerStratum:8,train:32,test:64,gap:.22,margin:.08,
  rootBase:useCV?924701000:924501000,suffixBase:useCV?924801000:924601000};
// The first 16 paths nominate an alternative. The next 16 paths confirm
// only that nominated alternative; the final 64 are never used to switch.
const nominateMin=.06, confirmMin=.02, oneSidedZ=1.645;
const den=36n*7776n**BigInt(3*cfg.tail);
const bp=n=>Number(n)/Number(den);
const same=(a,b)=>actionId(a)===actionId(b);
function outcomes(p,a){
  if(a.type==='SCORE_NOW')return [{dice:p.currentDice,w:36}];
  const n=5-a.held.length;
  assert(n===1||n===2);
  const out=DIST[n].map(({values,prob})=>({dice:[...a.held,...values],w:Math.round(prob*36)}));
  assert.equal(out.reduce((s,v)=>s+v.w,0),36);
  assert(out.every((o,i)=>Math.abs(o.w/36-DIST[n][i].prob)<1e-14));
  return out;
}
function shortlist(p,a,guide){
  const stop=guide({...p,rollsRemaining:0});
  const all=[stop,...uniqueSubsets(p.currentDice).filter(h=>h.length===3||h.length===4).map(held=>({type:'REROLL',held}))];
  const options=all.map(a=>({a,q:outcomes(p,a).reduce((s,{dice,w})=>s+w*guide({...p,currentDice:dice,rollsRemaining:0}).bpiv,0)/36}));
  const base=options.find(o=>same(o.a,a));
  assert(base&&Math.abs(base.q-a.bpiv)<1e-10);
  assert(options.every(o=>o.q<=base.q+1e-10));
  const others=options.filter(o=>!same(a,o.a)&&base.q-o.q<=cfg.gap)
    .sort((a,b)=>b.q-a.q);
  // One representative of each competing action size; preserve the best close
  // option with the same number of dice as v1 as well as a different size.
  const key=o=>o.a.type==='SCORE_NOW'?0:5-o.a.held.length;
  const alts=others.filter((o,i)=>others.findIndex(x=>key(x)===key(o))===i);
  return [base,...alts];
}
function replay(guide,seed,h,k){
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const seq=fairRollStream(seed);
  for(let turn=0;turn<14;turn++){
    const turnsRemaining=28-turn;
    if(turnsRemaining<(h===0?22:12))break;
    let currentDice=seq[turn][0];
    for(let n=0;n<3;n++){
      const p={scorecard,currentDice,rollsRemaining:2-n,turnsRemaining},a=guide(p);
      if(n===1&&band(turnsRemaining)===(h===0?'opening':'midgame')&&
        (k===0?a.type==='SCORE_NOW':a.type==='REROLL'&&a.held.length>=3)){
        const actions=shortlist(p,a,guide);
        if(actions.length>1&&actions.some(x=>x.a.type==='SCORE_NOW')&&actions.some(x=>x.a.type==='REROLL'))return {seed,p,h,k,actions};
        // Do not cherry-pick the later occurrences of a poorly contested root.
        return null;
      }
      if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,expanded(p,a));break;}
      currentDice=applyReroll(currentDice,a.held,seq[turn][n+1]);
    }
  }
  return null;
}
function collect(){
  const {guide}=cachedV1Guide(512),roots=[],scanned=[];
  for(const h of [0,1])for(const k of [0,1]){
    let count=0,i=0;
    for(;i<512&&count<cfg.rootsPerStratum;i++){
      const r=replay(guide,cfg.rootBase+4*i+2*h+k,h,k);
      if(r){roots.push(r);count++;}
    }
    assert.equal(count,cfg.rootsPerStratum);
    scanned.push({h,k,seeds:i});
  }
  assert(cfg.rootBase+2048<cfg.suffixBase);
  return {scanned,roots:roots.map((x,i)=>({...x,i}))};
}
function audit(bin,input){
  const {guide}=cachedV1Guide(512),continuation=p=>expanded(p,guide(p));
  return input.map(r=>{
    const groups=new Map();
    const branches=r.actions.map(({a})=>{
      const byScore=new Map();
      for(const {dice,w} of outcomes(r.p,a)){
        const p={...r.p,currentDice:dice,rollsRemaining:0},score=continuation(p),k=actionId(score);
        if(!groups.has(k))groups.set(k,{p,score,i:groups.size});
        const i=groups.get(k).i;
        byScore.set(i,(byScore.get(i)??0)+w);
      }
      assert.equal([...byScore.values()].reduce((s,v)=>s+v,0),36);
      return [...byScore];
    });
    const after=[...groups].map(([key,{p,score}])=>({key,card:applyScore(p.scorecard,p.currentDice,score)}));
    const controls=useCV?after.map(x=>firstRollControl(x.card,r.p.turnsRemaining-1)):null;
    const next=[];
    const cards=new Map(),seq=[],paths=cfg.train+cfg.test;
    for(let j=0;j<paths;j++){
      const stream=fairRollStream(cfg.suffixBase+128*r.i+j);
      if(controls)next.push(controls.map(f=>f(stream[29-r.p.turnsRemaining][0])));
      seq.push([...groups.values()].map(({p,score})=>{
        const card=suffixBoundary(p,score,stream,cfg.tail,continuation),key=JSON.stringify(card);
        if(!cards.has(key))cards.set(key,{i:cards.size,card});
        return cards.get(key).i;
      }));
    }
    const input=[...cards.values()].map(x=>x.card);
    const ex=boundaryBatchValues(bin,input,cfg.tail,{mode:'shared',cap:100000,timeout:140000});
    const cold=boundaryBatchValues(bin,input.slice(0,2),cfg.tail,{mode:'cold',cap:100000});
    assert.equal(ex.denominator*36n,den);
    assert.deepEqual(ex.numerators.slice(0,2),cold.numerators);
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
      let control;
      if(useCV&&i){
        const x=next.map(v=>{
          const ev=arm=>arm.reduce((s,[z,w])=>s+w*v[z]/36,0);
          return ev(branches[i])-ev(branches[0]);
        });
        const y=ds.map(bp);
        const mean=a=>a.reduce((s,z)=>s+z,0)/a.length;
        const x0=mean(x.slice(0,cfg.train)),y0=mean(y.slice(0,cfg.train));
        const sxx=x.slice(0,cfg.train).reduce((s,z)=>s+(z-x0)**2,0);
        const sxy=x.slice(0,cfg.train).reduce((s,z,j)=>s+(z-x0)*(y[j]-y0),0);
        const beta=sxx>1e-14?sxy/sxx:0;
        const corrected=summarize(y.slice(cfg.train).map((z,j)=>z-beta*x[cfg.train+j]));
        control={beta,raw:test,corrected,checkXMean:mean(x.slice(cfg.train))};
      }
      return {...a,train,test,control,trainSum:String(m),testSum:String(n),
        nominate:summarize(ds.slice(0,16).map(bp)),
        confirm:summarize(ds.slice(16,32).map(bp))};
    });
    const nominee=actionLabels.reduce((i,x,j)=>x.nominate.mean>actionLabels[i].nominate.mean?j:i,0);
    const confirmation=actionLabels[nominee].confirm;
    const se=confirmation.approx95?(confirmation.approx95[1]-confirmation.mean)/1.96:0;
    const lower=confirmation.mean-oneSidedZ*se;
    const eligible=actionLabels[nominee].nominate.mean>=nominateMin;
    const pick=eligible&&lower>confirmMin?nominee:0;
    // Naive control: same 32 selection paths, no independent admission.
    const naive=actionLabels.reduce((i,x,j)=>x.train.mean>actionLabels[i].train.mean?j:i,0);
    const raw=actionLabels[naive].train.mean>=nominateMin?naive:0;
    return {i:r.i,seed:r.seed,h:r.h,k:r.k,turnsRemaining:r.p.turnsRemaining,dice:r.p.currentDice,
      actions:actionLabels,branches,nominee,eligible,lower,pick,raw,labels:labels.length,endpoints:input.length};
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
  const summary=Object.fromEntries(['opening','midgame','combined'].map((m,h)=>{
    const g=rows.filter(r=>h===2||r.h===h);
    function result(key){
      const changed=g.filter(r=>r[key]>0);
      if(!changed.length)return {changes:0};
      const losses=changed.filter(r=>r.actions[r[key]].test.mean<0);
      return {changes:changed.length,losses:losses.length,
        rate:changed.length/g.length,
        acrossRoots:summarize(g.map(r=>r.actions[r[key]].test.mean)),
        observed:summarize(changed.map(r=>r.actions[r[key]].test.mean)),
        worst:changed.map(r=>({seed:r.seed,action:actionId(r.actions[r[key]].a),check:r.actions[r[key]].test}))
          .sort((a,b)=>a.check.mean-b.check.mean).slice(0,3)};
    }
    return [m,{roots:g.length,eligible:g.filter(r=>r.eligible).length,confirmed:result('pick'),naive:result('raw')}];
  }));
  const controlSummary=useCV?Object.fromEntries(['opening','midgame','combined'].map((m,h)=>{
    const g=rows.filter(r=>h===2||r.h===h);
    function sed(s){return ((s.approx95[1]-s.mean)/1.96)**2;}
    const rg=g.map(r=>r.actions.slice(1).map(a=>a.control));
    const means=rg.map(a=>a.reduce((s,x)=>s+sed(x.corrected)-sed(x.raw),0)/a.length);
    const all=rg.flat(), total=k=>all.reduce((s,x)=>s+sed(x[k]),0);
    return [m,{roots:g.length,comparisons:all.length,
      rawVariance:total('raw'),correctedVariance:total('corrected'),
      improved:all.filter(x=>sed(x.corrected)<sed(x.raw)).length,
      perRootDelta:summarize(means)}];
  })):undefined;
  console.log(JSON.stringify({cfg,controlSummary,nominateMin,confirmMin,oneSidedZ,denominator:String(den),scanned,summary,
    endpoints:rows.reduce((s,r)=>s+r.endpoints,0),labels:rows.reduce((s,r)=>s+r.labels,0)},null,2).slice(0,-2)+',\n  "rows":[\n'+rows.map(x=>'    '+JSON.stringify(x)).join(',\n')+'\n  ]\n}');
}
