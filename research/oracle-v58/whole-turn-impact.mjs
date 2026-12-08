import assert from 'node:assert/strict';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calculateScore } from '../../src/logic/scoring.js';
import { DIST, uniqueSubsets } from '../../src/logic/oracle/probabilities.js';
import { mathematicalReport } from './action-impact-report.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { diceKey, readLaterRolls } from './whole-turn-plan.mjs';

const D=7776n;
const weights=DIST.map(group=>group.map(({values,prob})=>
  [values,BigInt(Math.round(prob*Number(D)))]));
for(const w of weights)assert.equal(w.reduce((s,[,n])=>s+n,0n),D);
const scores=card=>CATEGORIES.filter(c=>card[c].includes(null));
const cardKey=card=>JSON.stringify(CATEGORIES.map(c=>card[c]));
const largest=a=>Object.values(a).reduce((x,y)=>x>y?x:y);

// Only the card and the legal (category, score) successors have to be
// exported. For a one-reroll choice, take the best legal score at each
// possible final roll and sum its exact value with multinomial weights.
export function prepareWholeTurnImpact(binary,root,cap,timeoutMs,{includePlan=true}={}){
  assert(typeof includePlan==='boolean');
  assert.equal(root.rollsRemaining,2);
  const run=nativeProbe(binary,root,cap,timeoutMs,{maxTurns:10,withPlan:includePlan,withStopValues:true});
  if(run.status!=='SOLVED_INTEGER')return run;
  const denominator=run.denominator/(D*D),original=cardKey(root.scorecard);
  assert.equal(denominator,D**BigInt(3*(root.turnsRemaining-1)));
  const cats=scores(root.scorecard), distinct=new Set();
  const possible=dice=>cats.map(c=>'score:'+c+':'+(calculateScore(c,dice)??0));
  const stopByRoll=new Map(weights[5].map(([dice])=>{
    const ids=possible(dice);
    const values=Object.fromEntries(ids.map(id=>{
      assert.equal(typeof run.stopValues[id],'bigint','missing exact successor score');
      distinct.add(id);
      return [id,run.stopValues[id]];
    }));
    return [diceKey(dice),values];
  }));
  assert.deepEqual([...distinct].sort(),Object.keys(run.stopValues).sort());
  const bestByRoll=new Map([...stopByRoll].map(([k,v])=>[k,largest(v)]));
  const holds=new Map();
  function valueOfHold(held){
    const key=diceKey(held);
    if(!holds.has(key)){
      const q=weights[5-held.length].reduce((sum,[dice,weight])=>
        sum+weight*bestByRoll.get(diceKey([...held,...dice])),0n);
      holds.set(key,q);
    }
    return holds.get(key);
  }
  function laterValues(position){
    const {scorecard,currentDice,rollsRemaining,turnsRemaining}=position;
    assert.equal(turnsRemaining,root.turnsRemaining);
    assert.equal(cardKey(scorecard),original,'cannot reuse plan after scoring');
    assert([0,1].includes(rollsRemaining));
    assert(currentDice.length===5&&currentDice.every(d=>Number.isSafeInteger(d)&&d>=1&&d<=6));
    const stop=stopByRoll.get(diceKey(currentDice));
    assert(stop);
    if(rollsRemaining===0)return {status:'EXACT',denominator,actions:{...stop}};
    const actions=Object.fromEntries(Object.entries(stop).map(([id,q])=>[id,q*D]));
    for(const held of uniqueSubsets(currentDice))if(held.length<5)actions['hold:'+diceKey(held)]=valueOfHold(held);
    return {status:'EXACT',denominator:denominator*D,actions};
  }
  const stages=includePlan?readLaterRolls(run.laterRolls,root.scorecard):undefined;
  const bytes=obj=>Buffer.byteLength(JSON.stringify(obj,(_,v)=>typeof v==='bigint'?String(v):v));
  // Size of the core JSON data fields; does not include timing metadata.
  const valueFields={denominator:run.denominator,numerators:run.actions,finalScoreValues:run.stopValues};
  if(includePlan)valueFields.laterRolls=run.laterRolls;
  return {status:run.status,rootValues:{status:run.status,denominator:run.denominator,actions:run.actions},
    stages,laterValues,laterReport:p=>mathematicalReport(p,laterValues(p)),
    successors:distinct.size,extraBytes:bytes(run.stopValues),valueFieldsBytes:bytes(valueFields)};
}
