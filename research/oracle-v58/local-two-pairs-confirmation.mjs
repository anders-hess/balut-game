import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={confirmationBase:927701000,paths:128,workers:7,margin:.04,z:3.1};
const den=7776n**21n,faces=[1,2,3,4,5,6];
const {guide}=cachedV1Guide(1024);
function incumbent(p,a=guide(p)){
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}
const order=held=>held.slice().sort((a,b)=>a-b).join('');
const id=a=>a.type==='REROLL'?'hold:'+order(a.held):actionId(a);
function actionSet(p,a){
  const n=faces.map(f=>p.currentDice.filter(v=>v===f).length);
  const pairs=faces.filter(f=>n[f-1]===2);
  if(pairs.length!==2)return null;
  const full=p.scorecard.fullHouse;
  if(!full.includes(null)||full.includes(0))return null;
  const singles=pairs.filter(f=>{
    if(f<4)return false;
    const cat=['fours','fives','sixes'][f-4],row=p.scorecard[cat];
    const slots=row.filter(x=>x===null).length,gap=BIG_POINT_RULES[cat].threshold-row.reduce((s,v)=>s+(v??0),0);
    return gap>0&&gap<=slots*5*f;
  });
  if(!singles.length)return null;
  const holds=[pairs.flatMap(f=>[f,f]),...singles.map(f=>[f,f])].map(held=>({type:'REROLL',held}));
  if(a.type==='REROLL'&&!holds.some(h=>id(h)===id(a)))return null;
  const stop=a.type==='SCORE_NOW'?a:incumbent({...p,rollsRemaining:0});
  assert.equal(stop.type,'SCORE_NOW');
  return [a,...[stop,...holds].filter(b=>id(a)!==id(b))];
}
function select(){
  const previous=JSON.parse(readFileSync(new URL('./local-two-pairs-last-roll.json',import.meta.url),'utf8'));
  const risks=new Set([927401007,927401011]);
  const chosen=previous.rows.filter(r=>r.selected>previous.cfg.margin||risks.has(r.seed));
  assert.equal(chosen.length,7);
  return chosen.map((r,i)=>{
    const a=actionSet(r.p,incumbent(r.p));
    assert.deepEqual(a.map(id),r.actions);
    const rival=a.find(x=>id(x)===r.nominee);
    assert(rival&&id(rival)!==id(a[0]));
    return {i,p:r.p,seed:r.seed,phase:r.phase,actions:[a[0],rival],
      selected:r.selected,prior:r.test,kind:risks.has(r.seed)?'downside-control':'nominated'};
  });
}
function outcome(p,a){
  if(a.type==='SCORE_NOW')return [{p,a,w:216}];
  const holds=a.held.slice(),free=[];
  p.currentDice.forEach((v,i)=>{const j=holds.indexOf(v);if(j<0)free.push(i);else holds.splice(j,1);});
  assert.equal(holds.length,0);assert([1,3].includes(free.length));
  const result=[];
  function fill(d,k){
    if(k===free.length){
      const final={...p,currentDice:d,rollsRemaining:0},score=incumbent(final);
      assert.equal(score.type,'SCORE_NOW');
      result.push({p:final,a:score,w:free.length===1?36:1});
      return;
    }
    for(const f of faces){
      const next=d.slice();next[free[k]]=f;fill(next,k+1);
    }
  }
  fill(p.currentDice,0);
  return result;
}
function key(card){
  const {categoryTotals,totalSmall}=calcTotals(card);
  return [...CATEGORIES.map(c=>card[c].filter(v=>v===null).length),
    ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
    ...['straight','fullHouse','balut'].map(c=>card[c].filter(v=>v>0).length),totalSmall].join(',');
}
function compact(p,a){
  const groups=new Map();
  for(const q of outcome(p,a)){
    const k=JSON.stringify(applyScore(q.p.scorecard,q.p.currentDice,q.a));
    if(!groups.has(k))groups.set(k,{...q,w:0});
    groups.get(k).w+=q.w;
  }
  assert.equal([...groups.values()].reduce((s,q)=>s+q.w,0),216);
  return [...groups.values()];
}
function measure(bin,roots){
  let endpoints=0,coldCount=0;
  function panel(r,actions,seed,reps){
    const distributions=actions.map(a=>compact(r.p,a));
    const cards=new Map();
    function intern(card){
      const k=key(card);
      if(!cards.has(k))cards.set(k,{i:cards.size,card});
      return cards.get(k).i;
    }
    const qs=Array.from({length:reps},(_,i)=>{
      const stream=fairRollStream(seed+1024*r.i+i);
      return distributions.map(d=>d.map(q=>[intern(suffixBoundary(q.p,q.a,stream,7,incumbent)),q.w]));
    });
    const input=[...cards.values()].map(q=>q.card),values=[];
    for(let i=0;i<input.length;i+=320){
      const part=input.slice(i,i+320);
      const ex=boundaryBatchValues(bin,part,7,{mode:'shared',cap:100000,timeout:180000});
      const cold=boundaryBatchValues(bin,part.slice(0,2),7,{mode:'cold',cap:100000});
      assert.equal(ex.denominator,den);assert.deepEqual(ex.numerators.slice(0,2),cold.numerators);
      values.push(...ex.numerators);coldCount+=cold.numerators.length;
    }
    endpoints+=input.length;
    const totals=qs.map(q=>q.map(d=>d.reduce((s,[i,w])=>s+values[i]*BigInt(w),0n)));
    return actions.slice(1).map((_,j)=>summarize(totals.map(a=>Number(a[j+1]-a[0])/Number(216n*den))));
  }
  const rows=roots.map(r=>{
    const [test]=panel(r,r.actions,cfg.confirmationBase,cfg.paths);
    const se=test.approx95?(test.approx95[1]-test.mean)/1.96:0;
    const lower=test.mean-cfg.z*se,upper=test.mean+cfg.z*se;
    return {seed:r.seed,phase:r.phase,p:r.p,actions:r.actions.map(id),selected:r.selected,kind:r.kind,prior:r.prior,test,lower,upper,
      confirmed:r.kind==='nominated'&&lower>cfg.margin, downsideConfirmed:r.kind==='downside-control'&&upper<0};
  });
  return {rows,endpoints,coldCount};
}
if(!isMainThread)parentPort.postMessage(measure(...workerData));
else{
  const roots=select(),bin=process.argv[2];assert(bin);
  const chunks=await Promise.all(roots.map(r=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[bin,[r]]});
    worker.once('message',resolve);worker.once('error',reject);worker.once('exit',c=>{if(c)reject(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows).sort((a,b)=>a.seed-b.seed);
  const stats=Object.fromEntries(['opening','midgame','all'].map((name,g)=>{
    const r=rows.filter(x=>x.kind==='nominated'&&(g===2||x.phase===g));
    return [name,{n:r.length,confirmed:r.filter(x=>x.confirmed).length,
      positive:r.filter(x=>x.test.mean>0).length,
      boardAverage:summarize(r.map(x=>x.test.mean))}];
  }));
  console.log(JSON.stringify({cfg,denominator:String(216n*den),stats,endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.coldCount,0),rows},null,2));
}
