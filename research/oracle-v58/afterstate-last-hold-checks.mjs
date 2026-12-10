import assert from 'node:assert/strict';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { uniqueSubsets } from '../../src/logic/oracle/probabilities.js';
import { expectedHold,pickLastHold,holdThreshold } from './afterstate-last-hold.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { actionId } from './rollout-screen.mjs';

function exhaustive(held,value){
  let sum=0,count=0;
  function go(dice){
    if(dice.length===5){sum+=value(dice);count++;return;}
    for(let i=1;i<=6;i++)go([...dice,i]);
  }
  go(held);
  assert.equal(count,6**(5-held.length));
  return sum/count;
}
const leaf=d=>d.reduce((a,x)=>a*x,1)+Number(d.every(x=>x===d[0]))*31;
for(const held of uniqueSubsets([1,1,2,4,6]).filter(d=>d.length<5)){
  assert(Math.abs(exhaustive(held,leaf)-expectedHold(held,leaf))<1e-8);
  assert(Math.abs(expectedHold(held,()=>1)-1)<1e-12);
}
const scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,[null,null,null,null]]));
const {guide}=cachedV1Guide();
let watched=0;
for(const currentDice of [[1,1,2,4,6],[1,1,1,4,6],[1,2,4,6,6],[1,2,3,4,6]]){
  const pos={currentDice,scorecard,rollsRemaining:1,turnsRemaining:28};
  const base=guide(pos);
  if(base.type!=='REROLL')continue;
  const {choice,gap}=pickLastHold(pos,base,guide);
  assert.equal(choice.type,'REROLL');
  assert(uniqueSubsets(currentDice).some(h=>h.length<5&&actionId({type:'REROLL',held:h})===actionId(choice)));
  assert(choice===base?gap===0:gap>=holdThreshold);
  watched++;
}
assert(watched>0);
console.log('PASS: weighted hold expectations match exhaustive ordered outcomes; recommendations are legal');
