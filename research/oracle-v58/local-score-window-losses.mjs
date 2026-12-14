import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {phase,choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {fix} from './local-score-aware-hold-model.mjs';

const roots=[
  {name:'first',seed:922802476,t:26,h:0,expected:['score:sixes:18','score:choice:25']},
  {name:'gap',seed:922802298,t:20,h:1,expected:['score:sixes:18','score:choice:24']},
  {name:'later',seed:922804622,t:14,h:1,expected:['score:fives:20','score:choice:26']}
],base=923001000,paths=128,tail=7;
const {guide}=cachedV1Guide(512),continuation=p=>fix(p,guide(p));
function find(root){
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const stream=fairRollStream(root.seed);
  for(let turn=0;turn<17;turn++){
    let currentDice=stream[turn][0];
    for(let n=0;n<3;n++){
      const p={scorecard,currentDice,rollsRemaining:2-n,turnsRemaining:28-turn},a=guide(p);
      if(a.type==='SCORE_NOW'){
        if(p.turnsRemaining===root.t){
          assert.equal(phase(root.t),-1);
          const c=choose(p,a,0,root.h),b=actionId(c)!==actionId(a)?c:slotOption(p,a,true);
          assert.deepEqual([a,b].map(actionId),root.expected);
          return {p,a,b};
        }
        scorecard=applyScore(scorecard,currentDice,fix(p,a));
        break;
      }
      assert(n<2);
      currentDice=applyReroll(currentDice,a.held,stream[turn][n+1]);
    }
  }
  assert.fail('expected event missing');
}
const out=roots.map((root,i)=>{
  const {p,a,b}=find(root);
  const cards=Array.from({length:paths},(_,j)=>{
    const stream=fairRollStream(base+256*i+j);
    return [a,b].map(x=>suffixBoundary(p,x,stream,tail,continuation));
  }).flat();
  const ex=boundaryBatchValues(process.argv[2],cards,tail,{mode:'shared',cap:100000});
  const cold=boundaryBatchValues(process.argv[2],cards.slice(0,2),tail,{mode:'cold',cap:100000});
  assert.equal(ex.denominator,7776n**21n);
  assert.deepEqual(ex.numerators.slice(0,2),cold.numerators);
  const deltas=Array.from({length:paths},(_,i)=>ex.numerators[2*i+1]-ex.numerators[2*i]);
  const vals=deltas.map(x=>Number(x)/Number(ex.denominator));
  return {...root,p,a,b,sum:String(deltas.reduce((s,n)=>s+n,0n)),estimate:summarize(vals)};
});
console.log(JSON.stringify({base,paths,tail,out},null,2));
