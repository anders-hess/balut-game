import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore,calcTotals} from '../../src/logic/scoring.js';
import {recommend} from '../../src/logic/oracle/index.js';
import {applyScore} from './rollout-screen.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {elevenTurnSuccessorBatchValues,ExactBoundaryLimit} from './boundary-batch-values.mjs';


const [binary,offsetText,countText,capText]=process.argv.slice(2);
const cap=Number(capText);
assert([25000,100000,250000].includes(cap));
const fixture=readFileSync(new URL('./exact-category-eleven-cohort-results.jsonl',import.meta.url),'utf8').trimEnd().split('\n').map(JSON.parse);
assert.equal(fixture.length,48);
const first=4258881000,offset=Number(offsetText),count=Number(countText);
assert(Number.isInteger(offset)&&Number.isInteger(count)&&offset>=0&&count>0&&offset+count<=48);
for(let i=offset;i<offset+count;i++) {
  const seed=first+i,{guide}=cachedV1Guide(256);
  const {p,a}=prefix(seed,guide,11);
  const open=CATEGORIES.filter(c=>p.scorecard[c].includes(null));
  assert.equal(p.turnsRemaining,11);
  assert.equal(p.scorecard[a.category].includes(null),true);
  assert.equal(recommend(p).actions[0].category,a.category);
  const scores=open.map(c=>calculateScore(c,p.currentDice)??0);
  const cards=open.map((category,j)=>applyScore(p.scorecard,p.currentDice,
    {type:'SCORE_NOW',category,score:scores[j]}));
  const v1=open.indexOf(a.category);
  assert.deepEqual(cards[v1],applyScore(p.scorecard,p.currentDice,a));
  const den=7776n**30n;
  const ref=fixture[i];
  assert.deepEqual({seed,left:p.rollsRemaining,dice:p.currentDice,open,scores,v1},
    {seed:ref.seed,left:ref.left,dice:ref.dice,open:ref.open,scores:ref.scores,v1:ref.v1});
  const started=performance.now();
  const values=cards.map(card=>{
    assert.equal(Object.values(card).flat().filter(x=>x===null).length,10);
    try {
      const q=elevenTurnSuccessorBatchValues(binary,[card],{cap,timeout:30000});
      assert.equal(q.denominator,den);
      assert(q.numerators[0]>=BigInt(calcTotals(card).totalBig)*den);
      return {n:String(q.numerators[0])};
    } catch(e) {
      if(!(e instanceof ExactBoundaryLimit)) throw e;
      return {limit:e.reason};
    }
  });
  const full=values.every(v=>v.n!==undefined);
  let best=v1;
  if(full) for(let j=0;j<open.length;j++) if(BigInt(values[j].n)>BigInt(values[best].n)) best=j;
  const gain=full?BigInt(values[best].n)-BigInt(values[v1].n):0n;
  if(cap===25000) assert.deepEqual(values,ref.values);
  else values.forEach((v,j)=>{if(ref.values[j].n!==undefined) assert.equal(v.n,ref.values[j].n);});
  console.error(JSON.stringify({cap,seed,decisionMs:Math.round(performance.now()-started)}));
  console.log(JSON.stringify({seed,left:p.rollsRemaining,dice:p.currentDice,open,scores,values,
    full,v1,best,gain:String(gain)}));
}
