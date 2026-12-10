import assert from 'node:assert/strict';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calculateScore } from '../../src/logic/scoring.js';
import { DIST, uniqueSubsets } from '../../src/logic/oracle/probabilities.js';
import { actionId } from './rollout-screen.mjs';
const D=7776n;
const key=dice=>dice.slice().sort((a,b)=>a-b).join('');
const ROLLS=DIST[5].map(x=>x.values);
const ROLL_BY_KEY=new Map(ROLLS.map((dice,i)=>[key(dice),i]));
const HOLD_OUTCOMES=DIST.slice(0,5).flatMap(bySize=>bySize.map(({values:held})=>{
  const outcomes=DIST[5-held.length].map(({values,prob})=>[ROLL_BY_KEY.get(key([...held,...values])),BigInt(Math.round(prob*Number(D)))]);
  assert.equal(outcomes.reduce((s,[,m])=>s+m,0n),D);
  return [held.join(''),outcomes];
}));

// Optimize only the zero/one reroll decisions on this scorecard. The
// stop values are supplied by the caller and need not be optimal.
export function makeTurnPolicy(scorecard,values){
  const stops=ROLLS.map(dice=>CATEGORIES.flatMap(category=>{
    if(!scorecard[category].includes(null))return [];
    const score=calculateScore(category,dice)??0;
    const a={type:'SCORE_NOW',category,score},id=actionId(a),q=values[id];
    assert.equal(typeof q,'bigint');
    return [{a,id,q}];
  }));
  const leader=xs=>xs.reduce((best,e)=>e.q>best.q?e:best);
  const bestStops=stops.map(xs=>leader(xs).q);
  const holds=new Map(HOLD_OUTCOMES.map(([held,os])=>[held,os.reduce((s,[i,m])=>s+bestStops[i]*m,0n)]));
  return ({currentDice,rollsRemaining},baseline)=>{
    assert([0,1].includes(rollsRemaining));
    const i=ROLL_BY_KEY.get(key(currentDice));
    let choices=stops[i];
    if(rollsRemaining===1){
      choices=choices.map(x=>({...x,q:x.q*D}));
      for(const held of uniqueSubsets(currentDice).filter(h=>h.length<5)){
        const a={type:'REROLL',held},q=holds.get(key(held));
        assert.equal(typeof q,'bigint');
        choices.push({a,id:actionId(a),q});
      }
    }
    const best=leader(choices),base=choices.find(e=>e.id===actionId(baseline));
    assert(base);
    // Keep V1 on ties, otherwise use category and physical hold order.
    return {action:base.q===best.q?baseline:best.a,values:choices,advantage:best.q-base.q};
  };
}
