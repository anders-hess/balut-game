import assert from 'node:assert/strict';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calculateScore,calcTotals,calcBonus} from '../../src/logic/scoring.js';
import {DIST} from '../../src/logic/oracle/probabilities.js';
import {fairRollStream} from './paired-benchmark.mjs';
import {applyScore} from './rollout-screen.mjs';
import {options} from './causal-score-panels.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {frozen} from './paired-card-value.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
const {guide}=cachedV1Guide(256),den=216n**5n,fac=[1,1,2,6,24,120];
function distribution(fields,target){
 const mass=new Map();
 for(const {values} of DIST[5]){
  const counts=Array(7).fill(0);for(const v of values)counts[v]++;
  const m=counts[target],w=BigInt(120/counts.reduce((a,b)=>a*fac[b],1))*91n**BigInt(m)*25n**BigInt(5-m);
  const key=fields.map(c=>calculateScore(c,values)??0).join(',');
  mass.set(key,(mass.get(key)??0n)+w);
 }
 assert.equal([...mass.values()].reduce((a,b)=>a+b),den);
 return [...mass].map(([k,w])=>[k.split(',').map(Number),w]);
}
// After the first hand lock its most frequent face, highest face on ties.
function majorityLaw(fields){
 const mass=new Map();
 for(const {values} of DIST[5]){
  const counts=Array(7).fill(0);for(const v of values)counts[v]++;
  let target=1;for(let v=2;v<=6;v++)if(counts[v]>=counts[target])target=v;
  const held=counts[target],released=5-held;
  const first=120/counts.reduce((a,b)=>a*fac[b],1);
  for(const {values:draw} of DIST[released]){
   const h=Array(7).fill(0);for(const v of draw)h[v]++;
   const mult=fac[released]/h.reduce((a,b)=>a*fac[b],1);
   const w=BigInt(first*mult)*36n**BigInt(held)*11n**BigInt(h[target])*5n**BigInt(released-h[target]);
   const dice=[...Array(held).fill(target),...draw];
   const key=fields.map(c=>calculateScore(c,dice)??0).join(',');
   mass.set(key,(mass.get(key)??0n)+w);
  }
 }
 assert.equal([...mass.values()].reduce((a,b)=>a+b),den);
 return [...mass].map(([k,w])=>[k.split(',').map(Number),w]);
}
for(const [f,fields] of [['fives','sixes'],['fours','choice'],['sixes','balut']].entries()){
 const laws=[4,5,6].map(t=>distribution(fields,t));
 for(let i=0;i<8;i++){
  const seed=982001000+8*f+i,stream=fairRollStream(seed);
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)])),step=0;
  for(const c of CATEGORIES){
   const k=c===fields[i%2]?3:fields.includes(c)?2:0;
   for(let j=0;j<4-k;j++){
    const hand=stream[step++].reduce((a,b)=>(calculateScore(c,b)??0)>(calculateScore(c,a)??0)?b:a);
    card=applyScore(card,hand,{type:'SCORE_NOW',category:c,score:calculateScore(c,hand)??0});
   }
  }
  assert.equal(step,23);
  const dice=stream[27][0],p={scorecard:card,currentDice:dice,turnsRemaining:5,rollsRemaining:0};
  const acts=options(card,dice),inc=acts.findIndex(a=>a.category===frozen(p,guide).category);
  assert.deepEqual(acts.map(a=>a.category),fields);
  const cards=acts.map(a=>applyScore(card,dice,a));
  const mom=calcTotals(card),fixed=mom.totalBig-calcBonus(mom.totalSmall)-fields.reduce((s,c)=>s+mom.categoryBigPoints[c],0);
  function evaluate(laws){
  const memo=new Map();
  function dp(k,l,x,y,raw){
   const key=[k,l,x,y,raw].join(',');
   if(memo.has(key))return memo.get(key);
   const progress=[x,y],slots=[k,l];
   if(!k&&!l)return BigInt(fixed+calcBonus(raw)+fields.reduce((s,c,j)=>s+(c==='balut'?2*progress[j]:BIG_POINT_RULES[c].points*Number(progress[j]>=BIG_POINT_RULES[c].threshold)),0));
   const totals=laws.map(law=>law.reduce((acc,[scores,w])=>{
    const next=[];
    for(let j=0;j<2;j++)if(slots[j]){
     const a=slots.slice(),b=progress.slice();a[j]--;b[j]+=fields[j]==='balut'?Number(scores[j]>0):scores[j];
     next.push(dp(...a,...b,raw+scores[j]));
    }
    return acc+w*next.reduce((a,b)=>a>b?a:b);
   },0n));
   const v=totals.reduce((a,b)=>a>b?a:b);memo.set(key,v);return v;
  }
  return cards.map(c=>{const t=calcTotals(c);return dp(...fields.map(k=>c[k].filter(v=>v===null).length),...fields.map(k=>k==='balut'?c[k].filter(v=>v>0).length:t.categoryTotals[k]),t.totalSmall);});
  }
  const original=evaluate(laws),macro=evaluate([...laws,majorityLaw(fields)]);
  const oldPick=original[1-inc]>original[inc]?1-inc:inc;
  const pick=macro[1-inc]>macro[inc]?1-inc:inc;
  const q=boundaryBatchValues(process.argv[2],cards,4);
  if(!i)assert.deepEqual(q,boundaryBatchValues(process.argv[2],cards,4,{mode:'cold'}));
  macro.forEach((v,j)=>assert(original[j]<=v&&v<=q.numerators[j]));assert.equal(den**4n,q.denominator);
  console.log(JSON.stringify({seed,fields,dice,small:mom.totalSmall,inc,oldPick,pick,original:original.map(String),macro:macro.map(String),q:q.numerators.map(String)}));
 }
}
