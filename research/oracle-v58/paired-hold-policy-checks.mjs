import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { uniqueSubsets } from '../../src/logic/oracle/probabilities.js';
import { features, predict } from './afterstate-score-model.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { actionId, applyScore } from './rollout-screen.mjs';
import { choosePairedHold } from './paired-hold-policy.mjs';

const fit=JSON.parse(readFileSync(process.argv[2]));
const {guide}=cachedV1Guide(128);
const scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
const p={scorecard,currentDice:[1,2,2,5,6],rollsRemaining:1,turnsRemaining:28};
const base=guide(p);
assert.equal(base.type,'REROLL');
assert.equal(choosePairedHold({...p,rollsRemaining:2},base,guide,fit),base);
const leaf=new Map();
function ordered(dice) {
  if (dice.length===5) {
    const score=guide({...p,currentDice:dice,rollsRemaining:0});
    const key=actionId(score);
    if (!leaf.has(key)) leaf.set(key,predict(fit.model,features(applyScore(scorecard,dice,score))));
    return leaf.get(key);
  }
  let sum=0;
  for (let face=1;face<=6;face++) sum+=ordered([...dice,face]);
  return sum/6;
}
let best=ordered(base.held)+fit.threshold, winner=base;
for (const held of uniqueSubsets(p.currentDice)) {
  if (held.length===5 || actionId({type:'REROLL',held})===actionId(base)) continue;
  const value=ordered(held);
  if (value>best) {best=value;winner={type:'REROLL',held};}
}
assert.equal(actionId(choosePairedHold(p,base,guide,fit)),actionId(winner));
console.log('PASS: fitted hold choice agrees with exhaustive ordered rolls');
