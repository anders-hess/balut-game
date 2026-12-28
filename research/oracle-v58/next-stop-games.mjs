import {readFileSync} from 'node:fs';
import {features,predict} from './afterstate-score-model.mjs';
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
const [native,batch,count='16']=process.argv.slice(2);
assert([1,16].includes(Number(count)));
const solve=makeDeepSolver(native,100000,120000);
const weights=JSON.parse(readFileSync(new URL('./afterstate-score-audit-results.json',import.meta.url))).summary.model;
function rival(card,dice,inc){
 const value=a=>predict(weights,features(applyScore(card,dice,a)));
 return options(card,dice).filter(a=>a.category!==inc.category).sort((a,b)=>value(b)-value(a))[0];
}
for(let i=0;i<Number(count);i++){
 const seed=978001000+i,stream=fairRollStream(seed),{guide}=cachedV1Guide(512);
 const base=p=>frozen(p,guide),memo=new Map(),recommendations=new Map(),audit=[];
 function rollout(p,inc){
  const key=JSON.stringify(p);
  if(recommendations.has(key))return recommendations.get(key);
  const alt=rival(p.scorecard,p.currentDice,inc),offset=i*64+(23-p.turnsRemaining)*4;
  function panel(start,n){
   const cards=[];
   for(let k=0;k<n;k++){
    const stream=fairRollStream(start+offset+k);
    for(const act of [inc,alt])cards.push(suffixBoundary(p,act,stream,7,base));
   }
   const q=boundaryBatchValues(batch,cards,7),den=Number(q.denominator);
   return Array.from({length:n},(_,k)=>Number(q.numerators[2*k+1])/den-Number(q.numerators[2*k])/den);
  }
  const x=panel(979001000,8),m=x.reduce((a,b)=>a+b)/8;
  const se=Math.sqrt(x.reduce((s,v)=>s+(v-m)**2,0)/56);
  const change=m-1.895*se>0.1;
  const pick=change?alt:inc;
  audit.push({turn:p.turnsRemaining,inc:inc.category,alt:alt.category,m,se,change,control:change?panel(980001000,16):[]});
  recommendations.set(key,pick);return pick;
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
    }else if(a.type==='SCORE_NOW'&&((t===23&&['opening','both'].includes(arm))||(t===15&&['midgame','both'].includes(arm)))){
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
