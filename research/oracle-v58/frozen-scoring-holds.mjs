import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore} from '../../src/logic/scoring.js';
import {DIST,uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {applyReroll,fairRollStream} from './paired-benchmark.mjs';
import {applyScore} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {features,trainRidge,predict} from './afterstate-score-model.mjs';
import {frozen} from './paired-card-value.mjs';

const {guide}=cachedV1Guide(512),den=7776n**21n,roll=7776n,bin=process.argv[2];
const bp=x=>Number(x)/Number(den*roll);
const key=d=>[...d].sort().join('');
const maxIndex=v=>v.reduce((best,x,j)=>x>v[best]?j:best,0);
const dist=DIST.map((rows,k)=>rows.map(({values,prob})=>({values,w:BigInt(Math.round(prob*6**k))*6n**BigInt(5-k)})));
for(const d of dist)assert.equal(d.reduce((s,x)=>s+x.w,0n),roll);
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
const seen=new Set();
function makeRoot(i,test){
 const prefixSeed=944301000+(test?1000:0)+i,turnSeed=(test?944501000:944401000)+i;
 const card=prefix(prefixSeed,guide,8).p.scorecard,signature=JSON.stringify(CATEGORIES.map(c=>card[c].slice().sort()));
 assert(!seen.has(signature));seen.add(signature);
 const stream=fairRollStream(turnSeed)[20],p={scorecard:card,currentDice:stream[0],turnsRemaining:8,rollsRemaining:2};
 const first=guide(p);
 if(first.type==='SCORE_NOW')return {prefixSeed,turnSeed,early:true};
 p.currentDice=applyReroll(p.currentDice,first.held,stream[1]);p.rollsRemaining=1;
 const ref=frozen(p,guide),v1=guide(p);
 const cards=[],byId=new Map(),leaves=new Map(),priors=[];
 function successor(dice,a){
  const category=a.category,id=category+'/'+calculateScore(category,dice);
  if(!byId.has(id)){
   byId.set(id,cards.length);cards.push(applyScore(card,dice,a));
   priors.push(bpivScoreNow(category,dice,card,8).bpiv);
  }return byId.get(id);
 }
 for(const {values:dice} of DIST[5])leaves.set(key(dice),successor(dice,frozen({...p,currentDice:dice,rollsRemaining:0},guide)));
 const stop=ref.type==='SCORE_NOW'?ref:frozen({...p,rollsRemaining:0},guide);
 const stopId=successor(p.currentDice,stop);
 const {denominator,numerators}=boundaryBatchValues(bin,cards,7);assert.equal(denominator,den);
 if(i===0)assert.deepEqual(boundaryBatchValues(bin,cards.slice().reverse(),7,{mode:'cold'}).numerators.reverse(),numerators);
 const fs=cards.map(features);
 const actions=[];
 function action(name,terms){
  const x=fs[0].map(()=>0);let prior=0,q=0n,total=0n;
  for(const [j,w] of terms){
   const prob=Number(w)/7776;total+=w;q+=w*numerators[j];prior+=prob*priors[j];
   for(let k=0;k<x.length;k++)x[k]+=prob*fs[j][k];
  }
  assert.equal(total,roll);actions.push({name,x,prior,q});
 }
 action('stop:'+stop.category,[[stopId,roll]]);
 for(const h of uniqueSubsets(p.currentDice).filter(h=>h.length<5)){
  action('hold:'+key(h),dist[5-h.length].map(({values,w})=>[leaves.get(key([...values,...h])),w]));
 }
 const idx=a=>a.type==='SCORE_NOW'?0:actions.findIndex(b=>b.name==='hold:'+key(a.held));
 const base=idx(ref),ref1=idx(v1);assert(base>=0&&ref1>=0);
 return {prefixSeed,turnSeed,dice:p.currentDice,actions,base,ref1};
}
const fit=[],valid=[],training=[];
for(let i=0;i<48;i++){
 const r=makeRoot(i,false);training.push(r.prefixSeed);if(r.early)continue;
 if(i>=32){valid.push(r);continue;}
 const b=r.actions[r.base];
 const examples=r.actions.filter(a=>a!==b).map(a=>{
  const y=bp(a.q-b.q),prior=a.prior-b.prior;
  return {x:a.x.map((v,k)=>v-b.x[k]),y:y-prior,w:1/(.25+Math.abs(y))};
 });
 const total=examples.reduce((s,e)=>s+e.w,0);
 fit.push(...examples.map(e=>({...e,w:e.w/total})));
}
const model=trainRidge(fit,.08);
function pick(r,margin){
 const pred=r.actions.map(a=>a.prior+predict(model,a.x)),j=maxIndex(pred);
 return pred[j]-pred[r.base]>margin?j:r.base;
}
// Highest margin first; exact validation gain selects, ties keep the conservative arm.
const margins=[1e9,.5,.2,.05];
const gains=margins.map(m=>valid.reduce((s,r)=>s+r.actions[pick(r,m)].q-r.actions[r.base].q,0n));
const margin=margins[maxIndex(gains)];
const rows=[];
for(let i=0;i<64;i++){
 const r=makeRoot(i,true);
 if(r.early){rows.push(r);continue;}
 const {actions,...rest}=r,j=pick(r,margin),best=maxIndex(actions.map(a=>a.q));
 rows.push({...rest,chosen:j,best,shadow:pick(r,.05),actions:actions.map(a=>[a.name,String(a.q)])});
}
console.log(JSON.stringify({model,training,validationN:valid.length,margins,validationGains:gains.map(String),margin,rows}));
