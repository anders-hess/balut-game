import assert from 'node:assert/strict';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calculateScore } from '../../src/logic/scoring.js';
import { DIST,uniqueSubsets } from '../../src/logic/oracle/probabilities.js';
import { mathematicalReport } from './action-impact-report.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { diceKey } from './whole-turn-plan.mjs';

const D=7776n;
const keyOf=card=>JSON.stringify(CATEGORIES.map(c=>card[c]));
const max=ns=>ns.reduce((a,b)=>a>b?a:b);
export const rollCases=DIST[5].map(({values})=>values);
const rolls=rollCases.map(dice=>{
  const holds=uniqueSubsets(dice).filter(d=>d.length<5).map(d=>diceKey(d));
  return {dice,key:diceKey(dice),holds};
});
const weighted=DIST.map(group=>group.map(({values,prob})=>[values,BigInt(Math.round(prob*Number(D)))]));
for(const w of weighted)assert.equal(w.reduce((a,[,n])=>a+n,0n),D);
const holdList=new Map();
for(const roll of rolls)for(const d of uniqueSubsets(roll.dice))if(d.length<5)holdList.set(diceKey(d),d);
assert.equal(holdList.size,210);
const pairs=[...holdList].map(([key,d])=>[key,weighted[5-d.length].map(([r,n])=>[diceKey([...d,...r]),n])]);

// Computing all scored successors does not depend on the actual first roll.
// The sentinel is only a way to invoke the existing native export; none of
// its root action numerators or any future dice are consumed by this plan.
export function precomputeExactImpact(binary,scorecard,cap,timeout){
  const cards=keyOf(scorecard);
  const turns=CATEGORIES.reduce((s,c)=>s+scorecard[c].filter(v=>v===null).length,0);
  assert(turns>=1&&turns<=10);
  const native=nativeProbe(binary,{scorecard,currentDice:[1,1,1,1,1],rollsRemaining:2,turnsRemaining:turns},
    cap,timeout,{maxTurns:10,withStopValues:true});
  if(native.status!=='SOLVED_INTEGER')return native;
  const denominator=native.denominator/(D*D);
  assert.equal(denominator,D**BigInt(3*(turns-1)));
  const cats=CATEGORIES.filter(c=>scorecard[c].includes(null));
  const distinct=new Set();
  const values0=new Map(rolls.map(({dice,key})=>[key,Object.fromEntries(cats.map(c=>{
    const id='score:'+c+':'+(calculateScore(c,dice)??0);
    distinct.add(id);
    assert(typeof native.stopValues[id]==='bigint');
    return [id,native.stopValues[id]];
  }))]));
  assert.deepEqual([...distinct].sort(),Object.keys(native.stopValues).sort());
  const best=values=>new Map([...values].map(([key,acts])=>[key,max(Object.values(acts))]));
  const step=(prev,stages)=>{
    const hi=best(prev);
    const hold=new Map(pairs.map(([k,x])=>[k,x.reduce((s,[r,n])=>s+n*hi.get(r),0n)]));
    return new Map(rolls.map(({key,holds})=>[key,Object.fromEntries([
      ...Object.entries(values0.get(key)).map(([id,q])=>[id,q*(D**BigInt(stages))]),
      ...holds.map(h=>['hold:'+h,hold.get(h)]),
    ])]));
  };
  const values1=step(values0,1),values2=step(values1,2),tables=[values0,values1,values2];
  function values(position){
    const {scorecard,currentDice,rollsRemaining,turnsRemaining}=position;
    assert.equal(keyOf(scorecard),cards,'scorecard changed: stale pre-roll values');
    assert.equal(turnsRemaining,turns);
    assert([0,1,2].includes(rollsRemaining));
    assert(currentDice.length===5&&currentDice.every(d=>Number.isInteger(d)&&d>=1&&d<=6));
    const actions=tables[rollsRemaining].get(diceKey(currentDice));
    assert(actions);
    return {status:'EXACT',denominator:denominator*D**BigInt(rollsRemaining),actions:{...actions}};
  }
  return {status:native.status,states:native.states,values,report:p=>mathematicalReport(p,values(p)),
    successors:distinct.size,bytes:Buffer.byteLength(JSON.stringify(native.stopValues,(_,v)=>typeof v==='bigint'?String(v):v))};
}
