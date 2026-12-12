import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {precomputeExactImpact} from './pre-roll-exact-impact.mjs';
import {exactImpactVsV1} from './exact-impact-vs-v1.mjs';

const fingerprint=card=>JSON.stringify(CATEGORIES.map(c=>card[c]));

// These functions are research-only. The runner models a prepare job on a
// separate worker; it does not claim that synchronous native work is frontend-safe.
export function beginPreparedImpact(scorecard,startedAtMs){
  assert(Number.isFinite(startedAtMs));
  return Object.freeze({card:fingerprint(scorecard),startedAtMs});
}

export function preparePlayerImpact(binary,scorecard,{cap=250000,timeoutMs=60000,now=()=>performance.now()}={}){
  const job=beginPreparedImpact(scorecard,now());
  const plan=precomputeExactImpact(binary,scorecard,cap,timeoutMs);
  const completedAtMs=now();
  assert(completedAtMs>=job.startedAtMs);
  return Object.freeze({...job,plan:Object.freeze(plan),completedAtMs});
}

export function preparedPlayerImpact(position,job,decisionAtMs){
  assert(Number.isFinite(decisionAtMs));
  return exactImpactVsV1(position,()=>{
    if(!job)return {status:'PREPARATION_PENDING'};
    if(fingerprint(position.scorecard)!==job.card)return {status:'STALE_PREPARATION'};
    if(!job.plan||decisionAtMs<job.completedAtMs)return {status:'PREPARATION_PENDING'};
    if(job.plan.status!=='SOLVED_INTEGER')return job.plan;
    return {...job.plan.values(position),status:'SOLVED_INTEGER'};
  });
}
