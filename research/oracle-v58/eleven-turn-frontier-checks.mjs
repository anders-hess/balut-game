import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { DESIGN } from './eleven-turn-frontier.mjs';
import { nativeProbe } from './native-tail-probe.mjs';

const slotCounts={fours:2,fives:2,sixes:2,straight:2,fullHouse:2,choice:1,balut:0};
const scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4-slotCounts[c]).fill(0).concat(Array(slotCounts[c]).fill(null))]));
const dead={scorecard,currentDice:[1,2,3,4,5],rollsRemaining:0,turnsRemaining:11};
const max={fours:20,fives:25,sixes:30,straight:20,fullHouse:30,choice:30,balut:50};
assert.equal(CATEGORIES.reduce((s,c)=>s+slotCounts[c]*max[c],0),280);
const bin=process.argv.find(x=>x.startsWith('--native='))?.slice(9);
if(bin){
  assert.throws(()=>nativeProbe(bin,dead,10000,5000,{maxTurns:10}),/outside native probe/);
  const x=nativeProbe(bin,dead,10000,5000,{maxTurns:11});
  assert.equal(x.status,'SOLVED_INTEGER');
  assert.equal(x.denominator,7776n**30n);
  assert.equal(Object.keys(x.actions).length,6);
  assert(Object.values(x.actions).every(q=>q===-2n*x.denominator));
  assert.deepEqual(nativeProbe(bin,dead,1,5000,{maxTurns:11}),{status:'STATE_LIMIT'});
}

if(process.argv.includes('--frozen')){
  const {design,parity,rows}=JSON.parse(readFileSync(new URL('./eleven-turn-frontier-results.json',import.meta.url)));
  assert.deepEqual(design,DESIGN);
  assert.deepEqual(parity.map(r=>r.turns),[8,8,9,9,10]);
  assert(parity.every(r=>r.states<=DESIGN.initialCap&&r.actions>0));
  assert.equal(rows.length,DESIGN.count);
  assert.equal(new Set(rows.map(r=>r.seed)).size,rows.length);
  for(const r of rows){
    assert(r.seed>=DESIGN.seedStart&&r.seed<DESIGN.seedStop);
    assert.equal(r.position.turnsRemaining,11);
    assert.equal(r.position.rollsRemaining,0);
    assert.equal(r.retry===null,r.initial.status==='SOLVED_INTEGER');
    for(const [x,cap] of [[r.initial,DESIGN.initialCap],[r.retry,DESIGN.retryCap]]){
      if(!x)continue;
      if(x.status!=='SOLVED_INTEGER'){
        assert(['STATE_LIMIT','TIMEOUT'].includes(x.status));
        assert(!x.actions&&!x.denominator);
        continue;
      }
      assert.equal(BigInt(x.denominator),7776n**30n);
      assert(x.states<=cap && typeof x.actions[r.v1]==='string');
      const best=Object.values(x.actions).map(BigInt).reduce((a,b)=>a>b?a:b);
      assert.deepEqual(x.best,Object.keys(x.actions).filter(id=>BigInt(x.actions[id])===best).sort());
      assert.equal(x.v1RegretBP,Number(best-BigInt(x.actions[r.v1]))/Number(BigInt(x.denominator)));
    }
  }
}
console.log('PASS: independent constant-payoff eleven-turn fixture, cap handling, parity and frozen root accounting');
