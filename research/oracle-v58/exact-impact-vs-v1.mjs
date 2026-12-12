import assert from 'node:assert/strict';
import {recommend} from '../../src/logic/oracle/index.js';
import {evaluate} from './action-bellman.mjs';
import {actionIdentity,actionLabelDanish,mathematicalReport,renderDanish} from './action-impact-report.mjs';
import {nativeProbe} from './native-tail-probe.mjs';
import {actionId} from './rollout-screen.mjs';

// Compare today's action only: every forced action is followed by the same
// optimal policy. This is not a forecast of the gap between full v1/v2 games.
export function exactImpactVsV1(position,solve) {
  const v1ActionId=actionId(recommend(position).actions[0]);
  const legal=evaluate({...position,lookahead:1});
  assert(legal.actions.some(a=>a.id===v1ActionId),'v1 action must be legal');
  const result=solve(position,legal.remaining);
  if(['STATE_LIMIT','TIMEOUT','OUTSIDE_EXACT_WINDOW','PREPARATION_PENDING','STALE_PREPARATION'].includes(result.status)) {
    return {objective:'expected-final-big-points',method:'unavailable',
      reason:result.status,v1ActionId,recommendedId:v1ActionId,certifiedBest:[],
      fallback:actionIdentity(legal.actions.find(a=>a.id===v1ActionId))};
  }
  assert.equal(result.status,'SOLVED_INTEGER');
  const report=mathematicalReport(position,result);
  const baseline=report.rows.find(row=>row.id===v1ActionId);
  const n=BigInt(baseline.finalBP[0].numerator),d=baseline.finalBP[0].denominator;
  const rows=report.rows.map(row=>{
    const {numerator,denominator}=row.finalBP[0];
    assert.equal(denominator,d);
    return {...row,deltaVsV1BP:{numerator:String(BigInt(numerator)-n),denominator:d}};
  });
  const recommendedId=report.certifiedBest.includes(v1ActionId)?v1ActionId:report.certifiedBest[0];
  return {...report,rows,v1ActionId,recommendedId,comparison:'same-optimal-continuation'};
}

export function nativeImpactVsV1(binary,position,{cap=250000,timeoutMs=60000,maxTurns=10}={}) {
  assert([7,10].includes(maxTurns));
  return exactImpactVsV1(position,(p,remaining)=>remaining>maxTurns
    ? {status:'OUTSIDE_EXACT_WINDOW'}
    : nativeProbe(binary,p,cap,timeoutMs,{maxTurns}));
}

export function renderImpactVsV1Danish(report) {
  if(report.method!=='unavailable')return renderDanish(report);
  const reason={
    OUTSIDE_EXACT_WINDOW:'Denne stilling er uden for området med eksakt beregning.',
    PREPARATION_PENDING:'Den eksakte beregning er ikke klar endnu.',
    STALE_PREPARATION:'Det forberedte resultat gælder et andet scorekort.',
    STATE_LIMIT:'Den eksakte beregning nåede sit loft.',
    TIMEOUT:'Den eksakte beregning nåede sin tidsgrænse.',
  }[report.reason];
  assert(reason);
  return 'Eksakte pointforskelle er ikke tilgængelige. '+reason+
    ' V1’s råd: '+actionLabelDanish(report.fallback)+'. Rådet er ikke bevist optimalt.\n';
}
