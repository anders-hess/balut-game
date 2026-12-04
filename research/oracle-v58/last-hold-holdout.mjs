import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';
import { exactContrast } from './last-reroll-audit.mjs';

export const DESIGN=Object.freeze({seedStart:670000,seedStop:670500,count:20,
  turnsRemaining:8,rollsRemaining:1,stateCap:100000,timeoutMs:12000});
const eligible=(p,a)=>p.turnsRemaining===DESIGN.turnsRemaining&&p.rollsRemaining===DESIGN.rollsRemaining&&a.type==='REROLL';

export function chooseLastHold(position,baseline,options) {
  if(!eligible(position,baseline))return null;
  const holds=options.filter(a=>a.type==='REROLL');
  const stops=options.filter(a=>a.type==='SCORE_NOW');
  const order=(a,b)=>a.lower===b.lower?a.id.localeCompare(b.id):a.lower>b.lower?-1:1;
  const reference=holds.find(a=>a.id===actionId(baseline));
  const top=holds.sort(order)[0], score=stops.sort(order)[0];
  assert(reference&&top&&score);
  return {
    baseline:reference.id, nominee:top.id, bestFeasibleScore:score.id,
    wouldSwitch:top.lower>reference.lower,
  };
}

function collect() {
  const rows=[];
  for(let seed=DESIGN.seedStart;seed<DESIGN.seedStop&&rows.length<DESIGN.count;seed++){
    const stream=fairRollStream(seed);
    const opening={turnsRemaining:28,rollsRemaining:2,currentDice:stream[0][0],
      scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]))};
    suffixScore(opening,fastV1Guide(opening),stream,fastV1Guide,(position,act)=>{
      if(eligible(position,act)) rows.push({position,seed,v1:actionId(act)});
    });
  }
  assert.equal(rows.length,DESIGN.count);
  return rows;
}

function study(binary) {
  const decisions=collect().map(row=>{
    const v1=recommend(row.position).actions[0];
    assert.equal(actionId(v1),row.v1);
    const feasible=evaluateFeasibleSchedule({...row.position,adaptiveTurns:2});
    const gate=chooseLastHold(row.position,v1,feasible.actions);
    assert(gate);
    return {...row,gate,feasible};
  });
  return decisions.map(({feasible,...row})=>{
    const {position,gate}=row;
    const ex=nativeProbe(binary,position,DESIGN.stateCap,DESIGN.timeoutMs,{maxTurns:10});
    if(process.env.ORACLE_PROGRESS) console.error(row.seed,gate.wouldSwitch,ex.status);
    if(!ex.actions)return {...row,status:ex.status};
    assert.equal(ex.denominator,feasible.denominator);
    assert(feasible.actions.every(a=>a.lower<=ex.actions[a.id]));
    const math=exactContrast(ex.actions,gate.baseline,{hold:gate.nominee,score:gate.bestFeasibleScore});
    const gain=gate.wouldSwitch?math.nomineeHoldDelta:0n;
    const bp=x=>Number(x)/Number(ex.denominator);
    const exact={
      bestFamily:math.bestFamily,bestHold:math.bestHold,
      baselineRegretBP:bp(math.baselineRegret),withinFamilyRegretBP:bp(math.withinFamilyRegret),
      candidateBP:bp(math.nomineeHoldDelta),gateGainBP:bp(gain),gateRegretBP:bp(math.baselineRegret-gain),
      gateGainSign:gain>0n?1:gain<0n?-1:0,
    };
    return {...row,status:ex.status,states:ex.states,exact};
  });
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  assert(process.argv[2]);
  const start=performance.now(),rows=study(process.argv[2]);
  console.log(JSON.stringify({design:DESIGN,rows,elapsedMs:Math.round(performance.now()-start)},null,2));
}
