import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {scratchOption} from './local-scratch-option.mjs';
import {phase} from './local-choice-quota-model.mjs';
import {fix} from './local-score-aware-hold-model.mjs';

const seed=922604236, base=922701000, paths=128, tail=7;
const {guide}=cachedV1Guide(512),continuation=p=>fix(p,guide(p));
function find(){
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const stream=fairRollStream(seed);
  for(let turn=0;turn<14;turn++){
    let currentDice=stream[turn][0];
    for(let n=0;n<3;n++){
      const p={scorecard,currentDice,rollsRemaining:2-n,turnsRemaining:28-turn},a=guide(p);
      if(a.type==='SCORE_NOW'){
        const b=phase(p.turnsRemaining)===1?scratchOption(p,a):a;
        if(b!==a)return {p,a,b};
        scorecard=applyScore(scorecard,currentDice,fix(p,a));
        break;
      }
      assert(n<2);
      currentDice=applyReroll(currentDice,a.held,stream[turn][n+1]);
    }
  }
  assert.fail('expected event missing');
}
const {p,a,b}=find();
assert.deepEqual([p.turnsRemaining,actionId(a),actionId(b)],[17,'score:fours:0','score:sixes:0']);
const cards=Array.from({length:paths},(_,i)=>{
  const stream=fairRollStream(base+i);
  return [a,b].map(x=>suffixBoundary(p,x,stream,tail,continuation));
}).flat();
const ex=boundaryBatchValues(process.argv[2],cards,tail,{mode:'shared',cap:100000});
const cold=boundaryBatchValues(process.argv[2],cards.slice(0,2),tail,{mode:'cold',cap:100000});
assert.equal(ex.denominator,7776n**21n);
assert.deepEqual(ex.numerators.slice(0,2),cold.numerators);
const deltas=Array.from({length:paths},(_,i)=>ex.numerators[2*i+1]-ex.numerators[2*i]);
const vals=deltas.map(x=>Number(x)/Number(ex.denominator));
console.log(JSON.stringify({seed,base,paths,tail,p,a,b,denominator:String(ex.denominator),
  sum:String(deltas.reduce((s,n)=>s+n,0n)),estimate:summarize(vals)},null,2));
