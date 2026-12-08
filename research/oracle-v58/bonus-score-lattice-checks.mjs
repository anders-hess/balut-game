import assert from 'node:assert/strict';
import { evaluate } from './action-bellman.mjs';
import { nativeProbe } from './native-tail-probe.mjs';

const [native] = process.argv.slice(2);
assert(native);
const base={
  fours:[12,16,12,16], fives:[10,10,15,null], sixes:[18,18,18,24],
  straight:[15,15,0,null], fullHouse:[7,8,9,12], choice:[11,14,15,16],
  balut:[0,0,0,null]
};
// Units 5 (Fives/Straight/Balut), 2 (Fours/Sixes), and a transition
// 1 → 5 when Choice closes. Each begins off a nontrivial lattice.
const cards=[
  base,
  { ...base,fours:[12,16,12,null], sixes:[18,18,18,null],
    fives:[10,10,15,0], straight:[15,15,0,0], balut:[0,0,0,0], choice:[11,14,15,16] },
  { ...base, balut:[0,0,0,0], choice:[11,14,15,null] },
  // Existing >450 bonus and recurring 50-point thresholds.
  { fours:[20,20,20,20], fives:[20,25,25,null], sixes:[24,30,30,30],
    straight:[20,20,20,null], fullHouse:[21,24,27,28], choice:[28,29,30,30],
    balut:[0,0,0,0] }
];
let checked=0;
for (const scorecard of cards) for (const rollsRemaining of [0,1,2]) {
  const turnsRemaining=Object.values(scorecard).flat().filter(x=>x===null).length;
  const position={scorecard,currentDice:[2,3,4,5,6],rollsRemaining,turnsRemaining};
  const expect=evaluate({...position,lookahead:turnsRemaining});
  const result=nativeProbe(native,position,200000,25000);
  assert.equal(result.status,'SOLVED_INTEGER');
  assert.equal(expect.status,'EXACT');
  assert.equal(expect.denominator,result.denominator);
  for (const {id,lower} of expect.actions) {
    assert.equal(result.actions[id],lower,id);
    checked++;
  }
}
console.log('PASS: '+checked+' exact bonus-lattice actions against independent JavaScript');
