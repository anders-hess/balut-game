import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { fastV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { pairedRollouts, suffixScore } from './rollout-screen.mjs';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { inspectSlate } from './shortlist-rollout.mjs';

const all = JSON.parse(readFileSync(new URL('./nomination-audit-results.json', import.meta.url))).rows;
const labeled = all.filter((r)=>r.status==='SOLVED_INTEGER');
const middle = [];
for (const seed of [607000, 607001, 607002]) {
  const stream=fairRollStream(seed);
  const scorecard=Object.fromEntries(CATEGORIES.map((cat)=>[cat,Array(4).fill(null)]));
  const opening={scorecard,currentDice:stream[0][0],rollsRemaining:2,turnsRemaining:28};
  const depths=[11,14,17,19], candidates=new Map(depths.map(n=>[n,[]]));
  suffixScore(opening,fastV1Guide(opening),stream,fastV1Guide,(p)=>candidates.get(p.turnsRemaining)?.push(p));
  for (const remaining of depths) {
    const available=candidates.get(remaining);
    const position=available[Math.min((seed+remaining)%3,available.length-1)];
    assert(position);
    middle.push({seed,remaining,position});
  }
}
function aggregate(rows) {
  return Object.fromEntries(['one','three'].map((arm)=>[arm,{
    roots:rows.length,
    trajectories:rows.reduce((s,x)=>s+x.screen[arm].trajectories,0),
    confirmations:rows.filter((x)=>x.screen[arm].confirmed).length,
    overrides:rows.filter((x)=>x.screen[arm].chosen!==x.screen.baseline).length,
    ...(rows[0].exact ? {
      exactStrictImprovements:rows.filter((x)=>x.exact[arm].selectedGain>0).length,
      exactStrictLosses:rows.filter((x)=>x.exact[arm].selectedGain<0).length,
      eligibleExactGains:rows.filter((x)=>x.exact.v1Regret>0).length,
      exactGainAmongLeaders:rows.filter((x)=>x.exact[arm].leaderGain>0).length,
      exactFinalRegretSum:rows.reduce((s,x)=>s+x.exact.v1Regret-x.exact[arm].selectedGain,0),
    } : {}),
  }]));
}
const run = (roots, seedBase) => roots.map((root,i)=>{
  const screen = inspectSlate(root.position,seedBase+i*1024,seedBase+i*1024+256);
  const row = { seed:root.seed, remaining:root.remaining, position:root.position, screen };
  if (root.actionNumerators) {
    assert.equal(screen.baseline,root.baseline);
    assert.deepEqual(screen.nominees,root.grades.feasible.ids);
    const base=BigInt(root.actionNumerators[root.baseline]);
    const den=BigInt(root.denominator);
    const gain=(id)=>Number(BigInt(root.actionNumerators[id])-base)/Number(den);
    row.exact={v1Regret:root.v1Regret,...Object.fromEntries(['one','three'].map((a)=>[a,{
      leaderGain:gain(screen[a].leader),selectedGain:gain(screen[a].chosen),
    }]))};
  }
  if(process.env.ORACLE_PROGRESS) console.error('slates', row.seed, row.remaining,
    screen.one.chosen, screen.three.chosen);
  return row;
});
const boundary=run(labeled,12040000);
const midgame=run(middle,12607000);
// Every accepted midgame action gets a separate, fixed-size replication.
const replications = midgame.flatMap((row, i) => {
  const { screen,position }=row;
  const ids = [...new Set([screen.one.chosen,screen.three.chosen])].filter((id)=>id!==screen.baseline);
  if (!ids.length) return [];
  const out = evaluateFeasibleSchedule({ ...position,adaptiveTurns:2 });
  const action=(id)=>out.actions.find((a)=>a.id===id);
  return ids.map((id,j)=>{
    const { pairs, ...evaluation }=pairedRollouts(position,action(screen.baseline),action(id),
      512,13207000+i*4096+j*1024,fastV1Guide);
    return { traceSeed:row.seed,remaining:row.remaining,baseline:screen.baseline,challenger:id,
      ...evaluation, wins:pairs.filter(({delta})=>delta>0).length,
      ties:pairs.filter(({delta})=>delta===0).length,losses:pairs.filter(({delta})=>delta<0).length };
  });
});
console.log(JSON.stringify({ summary:{boundary:aggregate(boundary),midgame:aggregate(midgame)}, boundary, midgame, replications },null,2));
