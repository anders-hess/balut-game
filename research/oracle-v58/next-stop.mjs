import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {features,predict} from './afterstate-score-model.mjs';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {frozen} from './paired-card-value.mjs';
import {options,stop} from './causal-score-panels.mjs';
import {applyScore,suffixBoundary} from './rollout-screen.mjs';
import {fairRollStream} from './paired-benchmark.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
const weights=JSON.parse(readFileSync(new URL('./afterstate-score-audit-results.json',import.meta.url))).summary.model;
const {guide}=cachedV1Guide(256),play=p=>frozen(p,guide);
function rival(card,dice,inc){
 const value=a=>predict(weights,features(applyScore(card,dice,a)));
 return options(card,dice).filter(a=>a.category!==inc.category).sort((a,b)=>value(b)-value(a))[0];
}
function panel(p,acts,base,n){
 const cards=[],ids=new Map(),rows=[];
 for(let k=0;k<n;k++){
  const stream=fairRollStream(base+k);
  rows.push(acts.map(a=>{
   const c=suffixBoundary(p,a,stream,7,play),key=JSON.stringify(c);
   if(!ids.has(key)){ids.set(key,cards.length);cards.push(c);}
   return ids.get(key);
  }));
 }
 const q=boundaryBatchValues(process.argv[2],cards,7);
 return rows.map(r=>r.map(j=>Number(q.numerators[j])/Number(q.denominator)));
}
const mean=x=>x.reduce((a,b)=>a+b,0)/x.length;
for(let i=0;i<4;i++){
 const seed=974001000+i,h=i%2?16:24,{p,a}=prefix(seed,play,h);
 const actions=[a,rival(p.scorecard,p.currentDice,a)];
 for(let j=0;j<4;j++){
  const offset=i*128+j*16,rolls=fairRollStream(975001000+offset)[29-h],arms=[];
  for(const act of actions){
   const card=applyScore(p.scorecard,p.currentDice,act);
   const {dice,a:inc}=stop(card,h-1,rolls,play),alt=rival(card,dice,inc);
   // Root action is a forced score. Its remaining reroll counter is immaterial.
   const next={scorecard:card,currentDice:dice,turnsRemaining:h-1,rollsRemaining:0};
   const pair=[inc,alt],inner=panel(next,pair,976001000+offset,8).map(([a,b])=>b-a);
   const m=mean(inner),se=Math.sqrt(inner.reduce((s,x)=>s+(x-m)**2,0)/56);
   const change=m-1.895*se>0.1;
   const outer=panel(next,pair,977001000+offset,8);
   arms.push({inc:inc.category,alt:alt.category,m,se,change,outer});
  }
  console.log(JSON.stringify({seed,h,j,root:actions.map(x=>x.category),arms}));
 }
}
