import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { nativeProbe } from './native-tail-probe.mjs';
import { BUDGET } from './constant-stop-frontier.mjs';
const binary=process.argv.find(x=>x.startsWith('--native='))?.slice(9);
const load=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
if(binary){
  const slots=[2,2,2,2,2,1,0];
  const scorecard=Object.fromEntries(CATEGORIES.map((c,i)=>[c,Array(4-slots[i]).fill(0).concat(Array(slots[i]).fill(null))]));
  for(const rollsRemaining of [0,1,2]){
    const x=nativeProbe(binary,{scorecard,currentDice:[1,2,3,4,5],rollsRemaining,turnsRemaining:11},
      10000,5000,{maxTurns:11});
    assert.equal(x.status,'SOLVED_INTEGER');
    assert(x.states>0&&x.states===x.constantStates);
    assert.equal(x.denominator,7776n**BigInt(30+rollsRemaining));
    assert(Object.values(x.actions).every(q=>q===-2n*x.denominator));
  }
}
if(process.argv.includes('--frozen')){
  const {budget,rows}=load('./constant-stop-frontier-results.json');
  const prior=load('./eleven-turn-frontier-results.json');
  assert.deepEqual(budget,BUDGET);
  assert.deepEqual(rows.map(x=>x.seed),prior.rows.map(x=>x.seed));
  for(const [i,r] of rows.entries()){
    const {reference:a,optimized:b}=r;
    assert.equal(r.first,i%2?'optimized':'reference');
    assert.equal(r.jointlyExact,a.status==='SOLVED_INTEGER'&&b.status==='SOLVED_INTEGER');
    if(r.jointlyExact){
      assert.equal(a.states,b.states); assert.equal(a.denominator,b.denominator);
      assert.deepEqual(a.actions,b.actions);
    }
    for(const x of [a,b]){
      if(x.status==='SOLVED_INTEGER'){
        assert.equal(BigInt(x.denominator),7776n**30n);
        const archived=prior.rows[i].retry??prior.rows[i].initial;
        if(archived.actions)assert.deepEqual(x.actions,archived.actions);
      }else assert(!x.actions&&['STATE_LIMIT','TIMEOUT'].includes(x.status));
    }
    if(b.status==='SOLVED_INTEGER')assert(Number.isInteger(b.constantStates)&&b.constantStates>=0&&b.constantStates<=b.states);
  }
}
console.log('PASS: constant-payoff shortcut, all reroll counts, prior root parity and budget accounting');
