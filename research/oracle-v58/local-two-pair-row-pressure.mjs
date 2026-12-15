import assert from 'node:assert/strict';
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

const cfg={roots:927801000,fit:927901000,test:928001000,perCell:3,limit:1152,fitPaths:12,testPaths:48,workers:6,margin:.04};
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
  if(singles.length!==2||a.type!=='REROLL'||a.held.length!==2||a.held[0]!==a.held[1]||!singles.includes(a.held[0]))return null;
  const alt=singles.find(f=>f!==a.held[0]);
  const gap=f=>{
    const cat=['fours','fives','sixes'][f-4];
    return Math.ceil((BIG_POINT_RULES[cat].threshold-p.scorecard[cat].reduce((s,v)=>s+(v??0),0))/f);
  };
  const need=[gap(a.held[0]),gap(alt)];
  const pressure=need[1]<=5&&need[0]>5;
  return {actions:[a,{type:'REROLL',held:[alt,alt]}],need,pressure};
}
function select(){
  const roots=[],counts=[0,0,0,0];let scanned=0;
  for(;scanned<cfg.limit&&counts.some(n=>n<cfg.perCell);scanned++){
    const seed=cfg.roots+scanned,stream=fairRollStream(seed);
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    round:for(let t=0;t<=16;t++){
      const turnsRemaining=28-t,phase=turnsRemaining>=22?0:1;
      let currentDice=stream[t][0];
      for(let j=0;j<3;j++){
        const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining},a=incumbent(p);
        if(j===1){
          const trial=actionSet(p,a);
          if(trial){
            const cell=phase*2+Number(trial.pressure);
            if(counts[cell]<cfg.perCell){
              roots.push({seed,p,phase,...trial,cell,i:roots.length});counts[cell]++;break round;
            }
          }
        }
        if(a.type==='SCORE_NOW'){
          scorecard=applyScore(scorecard,currentDice,a);break;
        }
        assert(j<2);currentDice=applyReroll(currentDice,a.held,stream[t][j+1]);
      }
    }
  }
  assert(roots.length>=6);
  assert.equal(new Set(roots.map(r=>r.seed)).size,roots.length);
  return {roots,scanned,counts};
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
    const fit=panel(r,r.actions,cfg.fit,cfg.fitPaths);
    const j=fit.reduce((best,v,i)=>v.mean>fit[best].mean?i:best,0);
    const [test]=panel(r,[r.actions[0],r.actions[j+1]],cfg.test,cfg.testPaths);
    const se=test.approx95?(test.approx95[1]-test.mean)/1.96:0;
    const lower=test.mean-3.1*se;
    return {seed:r.seed,phase:r.phase,cell:r.cell,need:r.need,p:r.p,actions:r.actions.map(id),nominee:id(r.actions[j+1]),fit,selected:fit[j].mean,test,lower,
      admitted:fit[j].mean>cfg.margin&&lower>cfg.margin};
  });
  return {rows,endpoints,coldCount};
}
if(!isMainThread)parentPort.postMessage(measure(...workerData));
else{
  const {roots,scanned,counts}=select(),bin=process.argv[2];assert(bin);
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[bin,roots.filter((r,i)=>i%cfg.workers===w)]});
    worker.once('message',resolve);worker.once('error',reject);worker.once('exit',c=>{if(c)reject(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows).sort((a,b)=>a.seed-b.seed);
  const stats=Object.fromEntries(['opening','midgame','all','openingNoPressure','openingPressure','midgameNoPressure','midgamePressure'].map((name,g)=>{
    const r=rows.filter(x=>g===2||(g<2?x.phase===g:x.cell===g-3)),a=r.filter(x=>x.selected>cfg.margin);
    return [name,{n:r.length,nominated:a.length,admitted:r.filter(x=>x.admitted).length,
      controlPositive:a.filter(x=>x.test.mean>0).length,controlNegative:a.filter(x=>x.test.mean<0).length,
      meanWithNominees:r.length?summarize(r.map(x=>x.selected>cfg.margin?x.test.mean:0)):null}];
  }));
  console.log(JSON.stringify({cfg,scanned,counts,denominator:String(216n*den),stats,endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.coldCount,0),rows},null,2));
}
