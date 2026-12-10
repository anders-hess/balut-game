import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DIST, uniqueSubsets } from '../../src/logic/oracle/probabilities.js';
import { features, predict } from './afterstate-score-model.mjs';
import { actionId, applyScore } from './rollout-screen.mjs';

const frozen=JSON.parse(readFileSync(new URL('./afterstate-score-audit-results.json',import.meta.url)));
const rollKey=dice=>dice.slice().sort((a,b)=>a-b).join('');
export const holdThreshold=.10;

// Exact roll probabilities; the value assigned to each leaf is learned.
export function expectedHold(held,value){
  let q=0;
  for(const {values,prob} of DIST[5-held.length])q+=prob*value([...held,...values]);
  return q;
}

export function pickLastHold(position,baseline,guide){
  assert(position.rollsRemaining===1&&baseline.type==='REROLL');
  const {currentDice,scorecard}=position;
  const byRoll=new Map(), byScore=new Map();
  function value(dice){
    const key=rollKey(dice);
    if(!byRoll.has(key)){
      const choice=guide({...position,currentDice:[...key].map(Number),rollsRemaining:0});
      const id=actionId(choice);
      if(!byScore.has(id))byScore.set(id,predict(frozen.summary.model,features(applyScore(scorecard,dice,choice))));
      byRoll.set(key,byScore.get(id));
    }
    return byRoll.get(key);
  }
  const baseQ=expectedHold(baseline.held,value);
  let choice=baseline,best=baseQ;
  for(const held of uniqueSubsets(currentDice)){
    if(held.length===5||rollKey(held)===rollKey(baseline.held))continue;
    const q=expectedHold(held,value);
    if(q>best+1e-12){choice={type:'REROLL',held};best=q;}
  }
  return best-baseQ>=holdThreshold?{choice,gap:best-baseQ}:{choice:baseline,gap:0};
}
