import assert from 'node:assert/strict';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';
import { recommend } from '../../src/logic/oracle/index.js';

const summarizePairs = (alternatives, baseline) => summarize(alternatives.map((v,i)=>v-baseline[i]));

export function screenSlates({ baseline, nominees, screenSeed, confirmSeed, stageBudget = 64, confirmPairs = 32 }, sample) {
  assert(Number.isInteger(stageBudget) && stageBudget >= 8);
  assert(Number.isInteger(confirmPairs) && confirmPairs >= 2);
  assert(Number.isInteger(screenSeed) && Number.isInteger(confirmSeed));
  assert(screenSeed >= 0 && screenSeed + stageBudget <= confirmSeed && confirmSeed + confirmPairs <= 2 ** 32);
  assert(nominees.length > 0 && nominees.length <= 3 && !nominees.includes(baseline));
  assert.equal(new Set(nominees).size,nominees.length);
  const memo = new Map();
  const values = (id, seed, n) => Array.from({length:n}, (_,i)=>{
    const key = id + '/' + (seed+i);
    if (!memo.has(key)) {
      const value = sample(id, seed+i);
      assert(Number.isInteger(value));
      memo.set(key, value);
    }
    return memo.get(key);
  });
  const result = {};
  for (const [name, ids] of [['one', nominees.slice(0,1)], ['three', nominees]]) {
    const n = Math.floor(stageBudget/(ids.length+1));
    const base = values(baseline, screenSeed, n);
    const screening = ids.map((id)=>({id, ...summarizePairs(values(id,screenSeed,n),base)}));
    const leader = screening.reduce((best,next)=>next.mean>best.mean?next:best);
    const arm = { screeningPairs:n, screening, leader:leader.id,
      trajectories:(ids.length+1)*n, confirmed:null, chosen:baseline };
    // This withdrawal rule is fixed before sampling. The selected leader
    // must pass a new check on independent dice; do not reuse screen scores.
    if (leader.mean > 0) {
      const paired = summarizePairs(values(leader.id,confirmSeed,confirmPairs),
        values(baseline,confirmSeed,confirmPairs));
      arm.trajectories += 2*confirmPairs;
      arm.confirmed = { n: confirmPairs, ...paired };
      if (paired.mean >= 0.1 && (paired.approx95?.[0] ?? -Infinity) > 0) arm.chosen = leader.id;
    }
    result[name] = arm;
  }
  return { ...result, uniqueTrajectories: memo.size, budgetPerArm: stageBudget + 2*confirmPairs };
}

export function inspectSlate(position, screenSeed, confirmSeed) {
  const started = performance.now();
  const ranked = evaluateFeasibleSchedule({ ...position, adaptiveTurns:2 });
  const byId = new Map(ranked.actions.map((a)=>[a.id,a]));
  const baseline = actionId(recommend(position).actions[0]);
  assert.equal(actionId(fastV1Guide(position)),baseline);
  assert(byId.has(baseline));
  const nominees = ranked.actions.map((a)=>a.id).filter((id)=>id!==baseline).slice(0,3);
  const slates = screenSlates({ baseline, nominees, screenSeed, confirmSeed }, (id,seed)=>
    suffixScore(position, byId.get(id), fairRollStream(seed), fastV1Guide));
  return { baseline, nominees, screenSeed, confirmSeed, ...slates,
    elapsedMs:Math.round(performance.now()-started) };
}
