import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calcTotals,calculateScore} from '../../src/logic/scoring.js';
import {features,delta,predict,trainRidge} from './afterstate-score-model.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {frozen} from './paired-card-value.mjs';
import {options} from './causal-score-panels.mjs';
import {applyScore,suffixBoundary} from './rollout-screen.mjs';
import {fairRollStream} from './paired-benchmark.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {prefix} from './five-turn-scoring-prefix.mjs';
const {guide}=cachedV1Guide(256),play=p=>frozen(p,guide);
const families=[[0,1,3],[2,4,5],[1,5,6],[0,2,4],[0,3,6],[1,4,5]];
const train=[];let model;
function choices(p,a){
 const acts=options(p.scorecard,p.currentDice),cards=acts.map(b=>applyScore(p.scorecard,p.currentDice,b));
 const xs=cards.map(features),inc=acts.findIndex(b=>b.category===a.category);assert(inc>=0);
 const raw=acts.map(b=>bpivScoreNow(b.category,p.currentDice,p.scorecard,7).bpiv);
 const prior=raw.map((v,j)=>j===inc?0:Math.min(0,v-raw[inc]));
 const scores=xs.map((x,j)=>prior[j]+(model?predict(model,delta(x,xs[inc])):0));
 const pick=scores.reduce((b,v,j)=>v>scores[b]?j:b,inc);
 return {acts,cards,xs,inc,pick,prior};
}
for(const [f,fields] of families.entries()){
 if(f===4){model=trainRidge(train,.3);console.log(JSON.stringify({model}));}
 for(let r=0;r<12;r++){
  const stream=fairRollStream(973001000+12*f+r),h=7;
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)])),step=0;
  for(const [j,c] of CATEGORIES.entries()){
   const k=fields.includes(j)?(fields.indexOf(j)===r%3?h-4:2):0;
   for(let s=0;s<4-k;s++){
    const ordinary=stream[step][0],biased=stream[step][1];step++;
    const dice=(r%4<2||s===0)?ordinary:
     [ordinary,biased,[1,2,3,4,5],[5,5,5,6,6],[6,6,6,6,6]].reduce((a,b)=>(calculateScore(c,b)??0)>(calculateScore(c,a)??0)?b:a);
    card=applyScore(card,dice,{type:'SCORE_NOW',category:c,score:calculateScore(c,dice)??0});
   }
  }
  assert.equal(step,28-h);
  const p={scorecard:card,currentDice:stream[27][0],turnsRemaining:h,rollsRemaining:0};
  const {acts,cards,xs,inc,pick,prior}=choices(p,play(p));
  const q=boundaryBatchValues(process.argv[2],cards,h-1);
  if(r===0)assert.deepEqual(q,boundaryBatchValues(process.argv[2],cards,h-1,{mode:'cold'}));
  if(!model)for(let j=0;j<3;j++)if(j!==inc)train.push({x:delta(xs[j],xs[inc]),y:Number(q.numerators[j]-q.numerators[inc])/Number(q.denominator)-prior[j],w:1});
  console.log(JSON.stringify({f,r,h,small:calcTotals(card).totalSmall,fields:acts.map(a=>a.category),inc,pick,q:q.numerators.map(String)}));
 }
}
