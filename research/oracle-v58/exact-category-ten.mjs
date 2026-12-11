import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore,calcTotals} from '../../src/logic/scoring.js';
import {recommend} from '../../src/logic/oracle/index.js';
import {applyScore} from './rollout-screen.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {extendedBoundaryBatchValues,ExactBoundaryLimit} from './boundary-batch-values.mjs';


const [binary,offsetText,countText]=process.argv.slice(2);
const first=4258801000,offset=Number(offsetText),count=Number(countText);
assert(Number.isInteger(offset)&&Number.isInteger(count)&&offset>=0&&count>0&&offset+count<=64);
for(let i=offset;i<offset+count;i++) {
  const seed=first+i,{guide}=cachedV1Guide(256);
  const {p,a}=prefix(seed,guide,10);
  const open=CATEGORIES.filter(c=>p.scorecard[c].includes(null));
  assert.equal(p.turnsRemaining,10);
  assert.equal(p.scorecard[a.category].includes(null),true);
  assert.equal(recommend(p).actions[0].category,a.category);
  const scores=open.map(c=>calculateScore(c,p.currentDice)??0);
  const cards=open.map((category,j)=>applyScore(p.scorecard,p.currentDice,
    {type:'SCORE_NOW',category,score:scores[j]}));
  const v1=open.indexOf(a.category);
  assert.deepEqual(cards[v1],applyScore(p.scorecard,p.currentDice,a));
  const den=7776n**27n;
  const values=cards.map(card=>{
    assert.equal(Object.values(card).flat().filter(x=>x===null).length,9);
    const lower=BigInt(calcTotals(card).totalBig)*den;
    // All category rewards and the total-small bonus are monotone.
    const maxima=[20,25,30,20,28,30,50];
    const ceiling=Object.fromEntries(CATEGORIES.map((c,j)=>[c,card[c].map(v=>v??maxima[j])]));
    const upper=BigInt(calcTotals(ceiling).totalBig)*den;
    const query=mode=>extendedBoundaryBatchValues(binary,[card],9,{mode,cap:250000,timeout:180000});
    let result;
    try {
      result=query('shared');
    } catch(e) {
      if(!(e instanceof ExactBoundaryLimit)) throw e;
      return {status:e.reason,lo:String(lower),hi:String(upper)};
    }
    assert.equal(result.denominator,den);
    const [q]=result.numerators;
    assert(q>=lower&&q<=upper);
    if(i===offset) assert.deepEqual(query('cold'),result);
    return {status:'exact',lo:String(q),hi:String(q)};
  });
  const lo=values.map(v=>BigInt(v.lo)),hi=values.map(v=>BigInt(v.hi));
  const tops=open.map((_,j)=>j).filter(j=>hi.every((x,k)=>k===j||lo[j]>=x));
  const best=tops.includes(v1)?v1:tops.find(j=>lo[j]>hi[v1])??v1;
  const status=values.every(v=>v.status==='exact')?'exact':tops.length?'certified':'bounded';
  const exactBeatsUncertified=open.map((_,j)=>j).filter(j=>!tops.includes(j)
    && values[j].status==='exact' && values[v1].status==='exact' && lo[j]>lo[v1]);
  console.log(JSON.stringify({seed,dice:p.currentDice,left:p.rollsRemaining,open,scores,
    v1,best,status,tops,values,exactBeatsUncertified,gainLo:String(best===v1?0n:lo[best]-hi[v1]),
    gainHi:String(best===v1?0n:hi[best]-lo[v1])}));
}
