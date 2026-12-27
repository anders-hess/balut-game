import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {fairRollStream,applyReroll} from './paired-benchmark.mjs';
import {applyScore,actionId,suffixBoundary} from './rollout-screen.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {frozen} from './paired-card-value.mjs';
import {options} from './causal-score-panels.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {makeDeepSolver} from './deep-paired-benchmark.mjs';
const [native,batch,count='8']=process.argv.slice(2);
assert([1,8].includes(Number(count)));
const solve=makeDeepSolver(native,100000,120000);
for(let i=0;i<Number(count);i++){
 const seed=955001000+i,stream=fairRollStream(seed),{guide}=cachedV1Guide(512);
 const base=p=>frozen(p,guide),memo=new Map(),recommendations=new Map(),audit=[];
 function rollout(p,inc){
  const key=JSON.stringify(p);
  if(recommendations.has(key))return recommendations.get(key);
  const choices=options(p.scorecard,p.currentDice);
  const index=128*i+(24-p.turnsRemaining)*4;
  const initial=choices.findIndex(a=>a.category===inc.category);assert(initial>=0);
  function panel(start,n,fields){
   const cards=[];
   for(let k=0;k<n;k++){
    const innovations=fairRollStream(start+index+k);
    for(const field of fields)cards.push(suffixBoundary(p,field,innovations,7,base));
   }
   return boundaryBatchValues(batch,cards,7).numerators;
  }
  const first=panel(956001000,4,choices);
  const totals=choices.map(()=>0n);
  first.forEach((q,j)=>totals[j%choices.length]+=q);
  const candidate=totals.reduce((j,q,k)=>q>totals[j]?k:j,initial);
  let best=initial;
  const log={turn:p.turnsRemaining,inc:inc.category,candidate:choices[candidate].category,
   fields:choices.map(a=>a.category),screen:totals.map(String),looks:[]};
  if(candidate!==initial){
   const pair=[inc,choices[candidate]];
   function differences(start,n){
    const q=panel(start,n,pair);
    return Array.from({length:n},(_,k)=>Number(q[2*k+1]-q[2*k])/Number(7776n**21n));
   }
   function stats(x){
    const n=x.length,mean=x.reduce((a,b)=>a+b,0)/n;
    const se=Math.sqrt(x.reduce((s,v)=>s+(v-mean)**2,0)/(n*(n-1)));
    return {n,mean,se};
   }
   let x=differences(957001000,12);
   for(const critical of [2.201,2.069]){
    const z=stats(x);log.looks.push(z);
    if(z.mean-critical*z.se>0){best=candidate;break;}
    if(z.mean+critical*z.se<=0||x.length===24)break;
    x=x.concat(differences(957001012,12));
   }
   log.audit=stats(differences(958001000,24));
  }
  log.pick=choices[best].category;audit.push(log);
  recommendations.set(key,choices[best]);return choices[best];
 }
 function run(arm){
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));const changes=[];
  for(const [turn,rolls] of stream.entries()){
   let dice=rolls[0];const t=28-turn;
   for(let j=0;j<3;j++){
    const p={scorecard:card,currentDice:dice,turnsRemaining:t,rollsRemaining:2-j};
    let a=arm==='v1'?guide(p):base(p);
    if(arm!=='v1'&&t<=7){
     const key=JSON.stringify(p);
     if(!memo.has(key)){
      const q=solve(p);assert.equal(q.status,'EXACT');
      const initial=q.actions.find(x=>x.id===actionId(a));assert(initial);
      memo.set(key,q.actions.reduce((b,x)=>x.lower>b.lower?x:b,initial));
     }
     a=memo.get(key);
    }else if(a.type==='SCORE_NOW'&&((t===24&&['opening','both'].includes(arm))||(t===16&&['midgame','both'].includes(arm)))){
     const next=rollout(p,a);if(next.category!==a.category)changes.push([t,a.category,next.category]);a=next;
    }
    if(a.type==='SCORE_NOW'){card=applyScore(card,dice,a);break;}
    assert(j<2);dice=applyReroll(dice,a.held,rolls[j+1]);
   }
  }
  assert(Object.values(card).flat().every(x=>x!==null));
  return {bp:calcTotals(card).totalBig,changes};
 }
 const arms=Object.fromEntries(['v1','v2','opening','midgame','both'].map(a=>[a,run(a)]));
 console.log(JSON.stringify({seed,arms,audit}));
}
