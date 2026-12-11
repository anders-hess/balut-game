import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore} from '../../src/logic/scoring.js';
import {applyScore} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

// Independently enumerate ordered draws and solve each distinct scored successor cold.
export function checkSixRoot(binary,root,holds,q) {
  const cards=[], ids=new Map(), masks=new Map();
  function successors(dice) {
    const key=[...dice].sort().join('');
    if(!masks.has(key)) {
      const candidates=CATEGORIES.filter(c=>root.scorecard[c].includes(null)).map(category=>{
        const score=calculateScore(category,dice)??0;
        const card=applyScore(root.scorecard,dice,{type:'SCORE_NOW',category,score});
        const id=JSON.stringify(card);
        if(!ids.has(id)) {ids.set(id,cards.length);cards.push(card);}
        return ids.get(id);
      });
      masks.set(key,candidates);
    }
    return masks.get(key);
  }
  function draws(held,visit) {
    if(held.length===5) return visit(held);
    for(let face=1;face<=6;face++) draws([...held,face],visit);
  }
  draws([],successors);
  const tail=root.turnsRemaining-1;
  const {numerators,denominator}=boundaryBatchValues(binary,cards,tail,{mode:'cold'});
  assert.equal(denominator,6n**BigInt(15*tail));
  for(const [i,h] of holds.entries()) {
    let value=0n;
    draws(h,d=>{value+=successors(d).map(j=>numerators[j]).reduce((a,b)=>a>b?a:b);});
    assert.equal(value*6n**BigInt(h.length),BigInt(q[i]));
  }
  assert.equal(denominator*6n**5n,7776n**BigInt(3*tail+1));
}
