import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { exactHeldContinuations } from './last-hold-continuation.mjs';
import { estimateEarlierContinuation,signedSuccessors,successorDistribution } from './earlier-last-hold.mjs';

export const DESIGN=Object.freeze({pathSeed:21000000,pairs:256});
export function decomposedHold(position,baseline,nominee,estimateBP){
  const out=evaluateFeasibleSchedule({...position,adaptiveTurns:2,withStopValues:true});
  const a=exactHeldContinuations(position,baseline,out.stopValues);
  const b=exactHeldContinuations(position,nominee,out.stopValues);
  assert.equal(a.optimal,out.actions.find(x=>x.id===baseline).lower);
  assert.equal(b.optimal,out.actions.find(x=>x.id===nominee).lower);
  const format=n=>Number(n)/Number(out.denominator);
  const feasible=format(b.optimal-a.optimal);
  const fixedScore=format(b.forced-a.forced);
  const scoringShift=format((b.forced-a.forced)-(b.optimal-a.optimal));
  return {feasible,bpFixedScore:fixedScore,scoringShift,continuationShift:estimateBP-fixedScore,
    modelScoreCost:{baseline:format(a.optimal-a.forced),nominee:format(b.optimal-b.forced)}};
}

function study(){
  const {rows}=JSON.parse(readFileSync(new URL('./earlier-last-hold-results.json',import.meta.url)));
  return rows.filter(r=>r.switched&&r.estimated).map((r,i)=>{
    const signed=signedSuccessors(successorDistribution(r.position,r.v1),successorDistribution(r.position,r.nominee));
    assert.deepEqual(signed.map(({id,diff})=>({id,diff})),r.signed);
    const independent=estimateEarlierContinuation(r.position,signed,DESIGN.pathSeed+i*1024,DESIGN.pairs);
    const components=decomposedHold(r.position,r.v1,r.nominee,independent.mean);
    assert.equal(components.feasible,r.feasibleGapBP);
    if(process.env.ORACLE_PROGRESS) console.error(r.seed,components,independent.mean);
    return {seed:r.seed,phase:r.phase,baseline:r.v1,nominee:r.nominee,priorEstimateBP:r.estimated.mean,
      independent,components};
  });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const start=performance.now(),rows=study();
  console.log(JSON.stringify({design:DESIGN,rows,elapsedMs:Math.round(performance.now()-start)},null,2));
}
