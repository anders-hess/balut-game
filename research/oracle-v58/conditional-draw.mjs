import assert from 'node:assert/strict';
import {DIST} from '../../src/logic/oracle/probabilities.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {frozen} from './paired-card-value.mjs';
import {fairRollStream,applyReroll} from './paired-benchmark.mjs';
import {options} from './causal-score-panels.mjs';
import {applyScore,suffixBoundary} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
const binary=process.argv[2],count=Number(process.argv[3]??4);
assert([1,4].includes(count));
const {guide}=cachedV1Guide(512),policy=p=>frozen(p,guide);
const factorial=[1,1,2,6,24,120];
for(let i=0;i<count;i++){
 const turns=i%2?16:24,seed=959001000+i,{p,a}=prefix(seed,policy,turns);
 const alt=options(p.scorecard,p.currentDice).filter(x=>x.category!==a.category)
  .sort((x,y)=>bpivScoreNow(y.category,p.currentDice,p.scorecard,turns).bpiv-bpivScoreNow(x.category,p.currentDice,p.scorecard,turns).bpiv)[0];
 const cards=new Map(), sampled=new Set(), integrated=new Set(),records=[];
 const id=card=>{const k=JSON.stringify(card);cards.set(k,card);return k;};
 function arm(action,stream,integrate,check){
  const card=suffixBoundary(p,action,stream,8,policy), rolls=stream[20];
  let dice=rolls[0];
  for(let j=0;j<3;j++){
   const pos={currentDice:dice,scorecard:card,rollsRemaining:2-j,turnsRemaining:8},move=policy(pos);
   if(move.type==='SCORE_NOW'){
    const k=id(applyScore(card,dice,move));return {k,m:[[k,7776]]};
   }
   const next=applyReroll(dice,move.held,rolls[j+1]);
   if(j!==1){dice=next;continue;}
   function score(d){return id(applyScore(card,d,policy({...pos,currentDice:d,rollsRemaining:0})));}
   const k=score(next);
   if(!integrate)return {k};
   const n=5-move.held.length,m=new Map();
   for(const {values} of DIST[n]){
    const freq=Array(7).fill(0);for(const v of values)freq[v]++;
    const w=6**(5-n)*factorial[n]/freq.reduce((acc,v)=>acc*factorial[v],1);
    const key=score([...move.held,...values]);m.set(key,(m.get(key)??0)+w);
   }
   assert.equal([...m.values()].reduce((x,y)=>x+y),7776);
   if(check){
    const ordered=new Map();
    for(let z=0;z<7776;z++){
     const physical=Array.from({length:5},(_,h)=>1+Math.floor(z/6**h)%6);
     const key=score(applyReroll(dice,move.held,physical));ordered.set(key,(ordered.get(key)??0)+1);
    }
    assert.deepEqual(m,ordered);
   }
   return {k,m:[...m]};
  }
  throw Error('turn did not stop');
 }
 for(let h=0;h<256;h++){
  const integrate=h<12,stream=fairRollStream(960001000+i*512+h);
  const pair=[a,alt].map(x=>arm(x,stream,integrate,h===0));
  const keys=pair.map(x=>x.k);
  if(!integrate&&new Set([...sampled,...keys]).size>integrated.size)break;
  for(const k of keys)sampled.add(k);
  if(integrate)for(const x of pair)for(const [k] of x.m)integrated.add(k);
  records.push(pair);
 }
 // Fixed-size independent decision check, excluded from both cost budgets.
 const holdout=Array.from({length:24},(_,h)=>{
  const stream=fairRollStream(961001000+i*512+h);
  return [a,alt].map(x=>arm(x,stream,false,false).k);
 });
 const keys=[...new Set([...sampled,...integrated,...holdout.flat()])];
 const q=boundaryBatchValues(binary,keys.map(k=>cards.get(k)),7);
 const val=new Map(keys.map((k,j)=>[k,q.numerators[j]]));
 const draws=records.map(pair=>Number(val.get(pair[1].k)-val.get(pair[0].k))/Number(q.denominator));
 const rb=records.slice(0,12).map(pair=>{
  const values=pair.map(x=>x.m.reduce((s,[k,w])=>s+BigInt(w)*val.get(k),0n));
  return Number(values[1]-values[0])/Number(7776n*q.denominator);
 });
 console.log(JSON.stringify({seed,turns,inc:a.category,alt:alt.category,integrated:integrated.size,sampled:sampled.size,rb,draws,control:holdout.map(([x,y])=>Number(val.get(y)-val.get(x))/Number(q.denominator))}));
}
