import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore,calcTotals} from '../../src/logic/scoring.js';
import {recommend} from '../../src/logic/oracle/index.js';
import {applyScore} from './rollout-screen.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {pickScoring} from './afterstate-score-policy.mjs';

const [binary,offsetText,countText]=process.argv.slice(2);
const first=4258781000,offset=Number(offsetText),count=Number(countText);
assert(Number.isInteger(offset)&&Number.isInteger(count)&&offset>=0&&count>0&&offset+count<=128);
for(let i=offset;i<offset+count;i++) {
  const seed=first+i,{guide}=cachedV1Guide(256);
  const {p,a}=prefix(seed,guide,8);
  const open=CATEGORIES.filter(c=>p.scorecard[c].includes(null));
  assert.equal(p.turnsRemaining,8);
  assert.equal(p.scorecard[a.category].includes(null),true);
  assert.equal(recommend(p).actions[0].category,a.category);
  const scores=open.map(c=>calculateScore(c,p.currentDice)??0);
  const cards=open.map((category,j)=>applyScore(p.scorecard,p.currentDice,
    {type:'SCORE_NOW',category,score:scores[j]}));
  const v1=open.indexOf(a.category);
  assert.deepEqual(cards[v1],applyScore(p.scorecard,p.currentDice,a));
  const heuristic=open.indexOf(pickScoring(p,a).choice.category);
  assert(heuristic>=0);
  const {numerators:q,denominator}=boundaryBatchValues(binary,cards,7);
  assert.equal(denominator,7776n**21n);
  cards.forEach((card,j)=>{
    assert.equal(Object.values(card).flat().filter(x=>x===null).length,7);
    assert(q[j]>=BigInt(calcTotals(card).totalBig)*denominator);
  });
  if(i===offset) assert.deepEqual(boundaryBatchValues(binary,cards,7,{mode:'cold'}),{denominator,numerators:q});
  const max=q.reduce((x,y)=>x>y?x:y);
  const best=q[v1]===max?v1:q.indexOf(max);
  console.log(JSON.stringify({seed,dice:p.currentDice,left:p.rollsRemaining,open,scores,
    v1,best,heuristic,q:q.map(String),gain:String(max-q[v1]),ties:q.filter(x=>x===max).length}));
}
