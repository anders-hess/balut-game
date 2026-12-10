import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { calculateScore } from '../../src/logic/scoring.js';
import { nativeProbe } from './native-tail-probe.mjs';
import { actionId } from './rollout-screen.mjs';
import { diceFromKey } from './whole-turn-plan.mjs';

export function enumerateLastRoll(position,id,visit) {
  assert.equal(position.rollsRemaining,1);
  assert.match(id,/^hold:[0-4]{6}$/);
  const held=diceFromKey(id.slice(5));
  const available=position.currentDice.slice();
  assert(held.length<=4);
  for(const d of held){
    const i=available.indexOf(d);
    assert(i>=0,'hold must be a legal proper submultiset');
    available.splice(i,1);
  }
  const slots=position.currentDice.map(x=>{
    const i=held.indexOf(x);
    if(i===-1)return null;
    held.splice(i,1);
    return x;
  });
  const count=available.length, complete=slots.slice();
  let outcomes=0;
  function enumerate(i){
    if(i<5){
      if(slots[i]!==null)enumerate(i+1);
      else for(let d=1;d<=6;d++){complete[i]=d;enumerate(i+1);}
      return;
    }
    visit({...position,currentDice:complete.slice(),rollsRemaining:0});
    outcomes++;
  }
  enumerate(0);
  assert.equal(outcomes,6**count);
  return {outcomes,weight:6**(5-count)};
}

export function exactHeldContinuations(position,id,scoreValues,guide=recommend) {
  let forced=0n, optimal=0n, lowerScoreChoices=0;
  const {outcomes,weight}=enumerateLastRoll(position,id,p=>{
    const action=guide(p).actions[0];
    assert.equal(action.type,'SCORE_NOW');
    assert(p.scorecard[action.category]?.includes(null));
    assert.equal(action.smallPoints??action.score,calculateScore(action.category,p.currentDice)??0);
    const chosen=scoreValues[actionId(action)];
    const all=CATEGORIES.filter(cat=>p.scorecard[cat].includes(null)).map(cat=>
      scoreValues['score:'+cat+':'+(calculateScore(cat,p.currentDice)??0)]);
    assert(all.length&&all.every(x=>typeof x==='bigint')&&typeof chosen==='bigint'&&all.includes(chosen));
    const best=all.reduce((a,b)=>a>b?a:b);
    forced+=chosen;optimal+=best;
    if(chosen<best)lowerScoreChoices++;
  });
  const scale=BigInt(weight);
  return {forced:forced*scale,optimal:optimal*scale,outcomes,lowerScoreChoices};
}

export function evaluateHeldPair(binary,position,gate,{stateCap=100000,timeoutMs=12000}={}){
  const run=nativeProbe(binary,position,stateCap,timeoutMs,{maxTurns:10,withStopValues:true});
  if(run.status!=='SOLVED_INTEGER')return {status:run.status};
  const a=exactHeldContinuations(position,gate.baseline,run.stopValues);
  const b=exactHeldContinuations(position,gate.nominee,run.stopValues);
  assert.equal(a.optimal,run.actions[gate.baseline]);
  assert.equal(b.optimal,run.actions[gate.nominee]);
  const d=run.denominator,bp=n=>Number(n)/Number(d);
  const optimal=b.optimal-a.optimal, forced=b.forced-a.forced;
  const summary=x=>({outcomes:x.outcomes,suboptimalScores:x.lowerScoreChoices,scoringCostBP:bp(x.optimal-x.forced)});
  return {status:run.status,baseline:gate.baseline,nominee:gate.nominee,stopValueCount:Object.keys(run.stopValues).length,
    exact:{optimalGainBP:bp(optimal),v1ScoringGainBP:bp(forced),gainNumerator:String(forced),denominator:String(d)},
    baselineOutcomes:summary(a),nomineeOutcomes:summary(b)};
}

function study(binary){
  const archive=JSON.parse(readFileSync(new URL('./last-hold-holdout-results.json',import.meta.url)));
  return archive.rows.filter(r=>r.gate.wouldSwitch).map(({seed,position,gate,exact:prior})=>{
    const {status,...result}=evaluateHeldPair(binary,position,gate);
    assert.equal(status,'SOLVED_INTEGER');
    assert.equal(result.exact.optimalGainBP,prior.gateGainBP);
    return {seed,...result};
  });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  assert(process.argv[2]);
  const start=performance.now(),rows=study(process.argv[2]);
  console.log(JSON.stringify({rows,elapsedMs:Math.round(performance.now()-start)},null,2));
}
