import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={train:926701000,test:926801000,trainRoll:926901000,testRoll:927001000,trainPer:24,testPer:16,trainPaths:48,testPaths:80,workers:8,lambda:3,gate:.075,bpivBand:.15,maxSmall:12};
const den=7776n**21n;
const {guide}=cachedV1Guide(1024);
function incumbent(p,a=guide(p)){
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}
const caps={fours:20,fives:25,sixes:30,choice:30};
const nOpen=(p,c)=>p.scorecard[c].filter(x=>x===null).length;
const pval=(p,a)=>bpivScoreNow(a.category,p.currentDice,p.scorecard,p.turnsRemaining).bpiv;
function actionFeatures(p,a){
  const c=a.category,row=p.scorecard[c],holes=nOpen(p,c),rule=BIG_POINT_RULES[c],after=holes-1;
  const total=row.reduce((s,v)=>s+(v??0),0),score=a.smallPoints;
  const alive=(slots,scored,dead)=>rule.type==='sum'?+(rule.threshold-scored>0&&rule.threshold-scored<=slots*caps[c]):
    rule.type==='filled'?+(!dead&&slots>0):+(slots>0);
  const dead=row.includes(0);
  const a0=alive(holes,total,dead),a1=alive(after,total+score,dead||score===0);
  const progress=rule.type==='sum'&&a0?(Math.min(rule.threshold,total+score)-total)/Math.max(1,rule.threshold-total):0;
  return [score/12,+(score===0),1/holes,+!after,a0-a1,progress,
    rule.type==='filled'&&a0?+!!score/holes:0,pval(p,a),
    ...CATEGORIES.map(k=>+(c===k))];
}
function comparisons(p,a){
  if(p.rollsRemaining!==0||a.smallPoints>cfg.maxSmall)return null;
  const b0=pval(p,a);
  let b,best=-Infinity;
  for(const category of CATEGORIES){
    if(category===a.category)continue;
    const x=bpivScoreNow(category,p.currentDice,p.scorecard,p.turnsRemaining);
    if(!x||x.smallPoints>cfg.maxSmall||Math.abs(x.bpiv-b0)>cfg.bpivBand)continue;
    if(x.bpiv>best){best=x.bpiv;b={type:'SCORE_NOW',category,smallPoints:x.smallPoints};}
  }
  if(!b)return null;
  const x0=actionFeatures(p,a),x1=actionFeatures(p,b),phase=p.turnsRemaining>=22?0:1;
  const x=x1.map((v,i)=>v-x0[i]);
  x.push(...[0,4,5,7].map(i=>x[i]*(phase===0?1:-1)));
  return {a,b,x,phase,bpiv:best-b0};
}
const blank=()=>Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
function roots(split){
  const target=cfg[split+'Per'],out=[],count=[0,0];let scanned=0;
  for(;scanned<8192&&out.length<2*target;scanned++){
    const seed=cfg[split]+scanned,stream=fairRollStream(seed);
    let scorecard=blank();
    round:for(let t=0;t<=16;t++){
      let currentDice=stream[t][0];
      const turnsRemaining=28-t,phase=turnsRemaining>=22?0:1;
      for(let j=0;j<3;j++){
        const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining},a=incumbent(p);
        if(a.type==='SCORE_NOW'){
          const x=count[phase]<target?comparisons(p,a):null;
          if(x){out.push({...x,seed,p,split,i:out.length});count[phase]++;break round;}
          scorecard=applyScore(scorecard,currentDice,a);break;
        }
        assert(j<2);currentDice=applyReroll(currentDice,a.held,stream[t][j+1]);
      }
    }
  }
  assert.deepEqual(count,[target,target]);
  return {out,scanned};
}
function key(card){
  const {categoryTotals,totalSmall}=calcTotals(card);
  return [...CATEGORIES.map(c=>card[c].filter(v=>v===null).length),
    ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
    ...['straight','fullHouse','balut'].map(c=>card[c].filter(v=>v>0).length),totalSmall].join(',');
}
function measure(bin,input){
  const boards=new Map();
  function intern(card){
    const k=key(card);
    if(!boards.has(k))boards.set(k,{i:boards.size,card});
    return boards.get(k).i;
  }
  const futures=input.map(r=>Array.from({length:cfg[r.split+'Paths']},(_,i)=>{
    const stream=fairRollStream(cfg[r.split+'Roll']+1024*r.i+i);
    return [r.a,r.b].map(a=>intern(suffixBoundary(r.p,a,stream,7,incumbent)));
  }));
  const all=[...boards.values()].map(b=>b.card),values=[];let cold=0;
  for(let i=0;i<all.length;i+=320){
    const group=all.slice(i,i+320);
    const ex=boundaryBatchValues(bin,group,7,{mode:'shared',cap:100000,timeout:180000});
    const control=boundaryBatchValues(bin,group.slice(0,2),7,{mode:'cold',cap:100000});
    assert.equal(ex.denominator,den);assert.deepEqual(ex.numerators.slice(0,2),control.numerators);
    values.push(...ex.numerators);cold+=control.numerators.length;
  }
  const rows=input.map((r,j)=>{
    const v=futures[j].map(([a,b])=>Number(values[b]-values[a])/Number(den));
    return {seed:r.seed,split:r.split,phase:r.phase,turn:r.p.turnsRemaining,from:actionId(r.a),to:actionId(r.b),
      x:r.x,bpiv:r.bpiv,reference:summarize(v)};
  });
  return {rows,endpoints:all.length,cold};
}
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function fit(rows,lambda){
  const n=rows[0].x.length;
  const A=Array.from({length:n},(_,i)=>Array.from({length:n+1},(_,j)=>i===j?lambda:0));
  for(const r of rows)for(let i=0;i<n;i++){
    for(let j=0;j<n;j++)A[i][j]+=r.x[i]*r.x[j];
    A[i][n]+=r.x[i]*(r.reference.mean-r.bpiv);
  }
  for(let i=0;i<n;i++){
    assert(A[i][i]>0);
    const d=A[i][i];for(let j=i;j<=n;j++)A[i][j]/=d;
    for(let k=0;k<n;k++)if(k!==i){
      const f=A[k][i];for(let j=i;j<=n;j++)A[k][j]-=f*A[i][j];
    }
  }
  return A.map(r=>r[n]);
}
assert.equal(fit([{x:[1],reference:{mean:2},bpiv:0}],1)[0],1);
if(!isMainThread)parentPort.postMessage(measure(...workerData));
else{
  const bin=process.argv[2];assert(bin);
  const tr=roots('train'),te=roots('test'),all=[...tr.out,...te.out];
  assert.equal(new Set(all.map(r=>r.seed)).size,all.length);
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[bin,all.filter((r,i)=>i%cfg.workers===w)]});
    worker.once('message',resolve);worker.once('error',reject);worker.once('exit',c=>{if(c)reject(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows).sort((a,b)=>a.seed-b.seed);
  const b=fit(rows.filter(r=>r.split==='train'),cfg.lambda);
  const test=rows.filter(r=>r.split==='test').map(r=>({...r,pred:r.bpiv+dot(b,r.x)}));
  const summary=Object.fromEntries(['opening','midgame','all'].map((name,g)=>{
    const r=test.filter(r=>g===2||r.phase===g);
    const a=r.filter(x=>x.pred>cfg.gate);
    const RMSE=k=>Math.sqrt(r.reduce((s,x)=>s+(x[k]-x.reference.mean)**2,0)/r.length);
    return [name,{n:r.length,rmseBPIV:RMSE('bpiv'),rmseModel:RMSE('pred'),switches:a.length,
      positive:a.filter(r=>r.reference.mean>0).length,negative:a.filter(r=>r.reference.mean<0).length,
      chosenImpact:summarize(r.map(x=>x.pred>cfg.gate?x.reference.mean:0)),
      worst:a.sort((x,y)=>x.reference.mean-y.reference.mean).slice(0,2).map(x=>[x.seed,x.turn,x.from,x.to,x.pred,x.reference.mean,x.reference.approx95])}];
  }));
  console.log(JSON.stringify({cfg,scanned:[tr.scanned,te.scanned],denominator:String(den),coef:b,summary,
    endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.cold,0),rows:[...rows.filter(r=>r.split==='train'),...test]},null,2));
}
