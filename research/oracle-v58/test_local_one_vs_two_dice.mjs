import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyReroll} from './paired-benchmark.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {actionId} from './rollout-screen.mjs';
const {guide}=cachedV1Guide(512);
const scores=p=>actionId(choose(p,guide(p),0));
const {rows}=JSON.parse(readFileSync(new URL('./local-one-vs-two-dice-results.json',import.meta.url)));
assert.equal(rows.length,32);
let checked=0;
for(const {p,a,b} of rows)for(const {held} of [a,b]){
  const positions=[],remaining=held.slice();
  p.currentDice.forEach((v,i)=>{const j=remaining.indexOf(v); if(j<0)positions.push(i);else remaining.splice(j,1);});
  assert.equal(positions.length,5-held.length);
  for(let i=0;i<6**positions.length;i++){
    const faces=positions.map((_,j)=>1+Math.floor(i/6**j)%6);
    const innovation=p.currentDice.slice();
    positions.forEach((position,j)=>innovation[position]=faces[j]);
    const physical=applyReroll(p.currentDice,held,innovation);
    const concatenated=[...held,...faces];
    assert.deepEqual(physical.toSorted(),concatenated.toSorted());
    assert.equal(scores({...p,rollsRemaining:0,currentDice:physical}),
      scores({...p,rollsRemaining:0,currentDice:concatenated}));
    checked++;
  }
}
assert.equal(checked,1344);
console.log(checked,'scoring decisions agree with the physical-index reroll.');
