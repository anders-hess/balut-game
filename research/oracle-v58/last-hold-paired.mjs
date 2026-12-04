import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { makeDeepSolver } from './deep-paired-benchmark.mjs';
import { chooseLastHold } from './last-hold-holdout.mjs';
import { mergeScratchBatches, pairedPreTailGate } from './scratch-score-paired.mjs';

export const DESIGN=Object.freeze({games:48,seedBase:680000,stateCap:100000,timeoutMs:12000});
export function makeFrozenHoldPolicy() {
  const tests=[];
  const choose=(position,baseline)=>{
    if(position.turnsRemaining!==8||position.rollsRemaining!==1||baseline.type!=='REROLL')return null;
    const feasible=evaluateFeasibleSchedule({...position,adaptiveTurns:2});
    const gate=chooseLastHold(position,baseline,feasible.actions);
    assert(gate);
    tests.push({turnsRemaining:position.turnsRemaining,rollsRemaining:position.rollsRemaining,
      baseline:gate.baseline,nominee:gate.nominee,switched:gate.wouldSwitch});
    return gate.wouldSwitch?feasible.actions.find(a=>a.id===gate.nominee):null;
  };
  return {choose,diagnostic:()=>({eligible:tests.length,tests})};
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const [mode,param,count]=process.argv.slice(2);
  assert(mode);
  const data=mode==='--merge'
    ? mergeScratchBatches(process.argv.slice(4).map(f=>JSON.parse(readFileSync(f))),Number(param),DESIGN)
    : pairedPreTailGate(makeDeepSolver(mode,DESIGN.stateCap,DESIGN.timeoutMs),
      param===undefined?DESIGN:{seedBase:Number(param),games:Number(count)},
      makeFrozenHoldPolicy,{lastHold:true});
  console.log(JSON.stringify({design:DESIGN,...data},null,2));
}
