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
const seen=new Set();
function board(i,train){
 const prefixSeed=(train?943701000:944001000)+i,turnSeed=(train?943801000:944101000)+i;
 const card=prefix(prefixSeed,guide,8).p.scorecard;
 const signature=JSON.stringify(CATEGORIES.map(c=>[...card[c]].sort()));
 assert(!seen.has(signature));seen.add(signature);
 const throws=fairRollStream(turnSeed)[20],positions=[];
 let dice=throws[0];
 for(let left=2;left>=0;left--){
  const p={currentDice:dice,scorecard:card,turnsRemaining:8,rollsRemaining:left},a=guide(p);
  if(left<2)positions.push(p);
  if(a.type==='SCORE_NOW')break;
  dice=applyReroll(dice,a.held,throws[3-left]);
 }
 return {prefixSeed,turnSeed,card,positions};
}
function labels(root,check){
 const open=CATEGORIES.filter(c=>root.card[c].includes(null));
 const cards=[],index=new Map(),ids=new Map(),names=[];
 for(const {values:dice} of DIST[5]){
  ids.set(key(dice),open.map(category=>{
   const score=calculateScore(category,dice)??0,name=category+'/'+score;
   if(!index.has(name)){index.set(name,cards.length);names.push(name);
    cards.push(applyScore(root.card,dice,{type:'SCORE_NOW',category,score}));}
   return index.get(name);
  }));
 }
 const {numerators:q,denominator}=boundaryBatchValues(bin,cards,7);
 assert.equal(denominator,den);
 if(check)assert.deepEqual(boundaryBatchValues(bin,cards.slice().reverse(),7,{mode:'cold'}).numerators.reverse(),q);
 return {open,ids,q,x:cards.map(features),names};
}
// Train only on contrasts that could change the recommended category.
function topContrasts(l){
 const rows=[];
 for(const ids of l.ids.values()){
  const best=ids[maxIndex(ids.map(i=>l.q[i]))];
  for(const other of ids){
   if(other===best)continue;
   const gap=Number(l.q[best]-l.q[other])/Number(den);
   // Cost-weight the competitive alternatives; far-away pairs carry no signal.
   if(gap>0.75)continue;
   rows.push({x:l.x[best].map((x,j)=>x-l.x[other][j]),y:gap,w:Math.max(.05,gap)});
  }
 }
 const total=rows.reduce((s,r)=>s+r.w,0);
 return rows.flatMap(r=>[{...r,w:r.w/(2*total)},{x:r.x.map(x=>-x),y:-r.y,w:r.w/(2*total)}]);
}
function score(p,l,model){
 const preds=l.x.map(x=>predict(model,x)),leaves=new Map();
 for(const [d,ids] of l.ids){
  const f={...p,currentDice:[...d].map(Number),rollsRemaining:0};
  const picks=[guide(f),frozen(f,guide)].map(a=>ids[l.open.indexOf(a.category)]);
  const m=ids[maxIndex(ids.map(i=>preds[i]))];
  leaves.set(d,{q:[l.q[ids[maxIndex(ids.map(i=>l.q[i]))]],...picks.map(i=>l.q[i]),l.q[m]],est:preds[m]});
 }
 const ids=l.ids.get(key(p.currentDice));
 const actions=ids.map((i,j)=>({name:l.open[j],q:Array(4).fill(l.q[i]*roll),est:preds[i]}));
 if(p.rollsRemaining)for(const h of uniqueSubsets(p.currentDice).filter(h=>h.length<5)){
  const q=Array(4).fill(0n);let est=0;
  for(const {values,w} of dist[5-h.length]){
   const leaf=leaves.get(key([...h,...values]));
   for(let j=0;j<4;j++)q[j]+=w*leaf.q[j];
   est+=Number(w)*leaf.est/7776;
  }
  actions.push({name:'hold/'+key(h),q,est});
 }
 const ai=a=>actions.findIndex(o=>o.name===(a.type==='SCORE_NOW'?a.category:'hold/'+key(a.held)));
 const chosen=[ai(guide(p)),ai(frozen(p,guide)),maxIndex(actions.map(o=>o.est))];assert(chosen.every(j=>j>=0));
 const best=actions[maxIndex(actions.map(o=>o.q[0]))].q[0];
 let pairs=0,right=0,error=0;
 actions.forEach((a,i)=>actions.slice(i+1).forEach(b=>{
  const d=a.q[0]-b.q[0];if(!d)return;
  const estimated=a.est-b.est;pairs++;right+=estimated===0?.5:Number((estimated>0)===(d>0n));
  error+=Math.abs(estimated-bp(d));
 }));
 return {left:p.rollsRemaining,dice:p.currentDice,chosen:chosen.map(j=>actions[j].name),
  firstRegret:chosen.map(j=>bp(best-actions[j].q[0])),policyRegret:chosen.map((j,k)=>bp(best-actions[j].q[k+1])),
  pairs,right,error,actions:actions.map(o=>[o.name,String(o.q[0]),o.est])};
}
const training=[],test=[],examples=[];
function archive(root,l){
 return {prefixSeed:root.prefixSeed,turnSeed:root.turnSeed,card:root.card,labels:l.names.map((name,i)=>[name,String(l.q[i])])};
}
for(let i=0;i<32;i++){
 const r=board(i,true),l=labels(r,i===0);examples.push(...topContrasts(l));training.push(archive(r,l));
}
const model=trainRidge(examples,.08);
for(let i=0;i<32;i++){
 const r=board(i,false),l=labels(r,i===0);
 test.push({prefixSeed:r.prefixSeed,decisions:r.positions.map(p=>{const {actions,...rest}=score(p,l,model);return rest;})});
}
console.log(JSON.stringify({denominator:String(den),trainingBoards:training.length,model,test}));
