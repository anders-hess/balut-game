import assert from 'node:assert/strict';
import { screenSlates } from './shortlist-rollout.mjs';
import { summarize } from './paired-benchmark.mjs';

export const EXTRA_PAIRS=512;
export const EXTRA_OFFSET=512;
export const LOWER_REQUIRED=0.1;
export const EXTRA_Z=2.58;

export function extraDecision(previous, baseline, runFresh) {
  const confirm=previous.confirmed;
  if(previous.chosen !== baseline) return { status:'KEEP_INITIAL',chosen:previous.chosen };
  if(!confirm || confirm.mean<LOWER_REQUIRED) return { status:'NO_EXTRA',chosen:baseline };
  const deltas=runFresh(previous.leader);
  assert(deltas.length===EXTRA_PAIRS && deltas.every(Number.isInteger));
  const stats=summarize(deltas);
  const approx=stats.approx95;
  const half=approx ? (approx[1]-approx[0])/2 : null;
  const band=half===null?null:[
    stats.mean-half/1.96*EXTRA_Z,stats.mean+half/1.96*EXTRA_Z,
  ];
  const accept=band && band[0] > LOWER_REQUIRED;
  return { status:accept?'ACCEPT_EXTRA':'REJECT_EXTRA',chosen:accept?previous.leader:baseline,
    independent:{...stats,interval:band,pairs:deltas.length} };
}

export function targetedConfirm({baseline,nominee,screenSeed}, sample) {
  assert(nominee&&nominee!==baseline);
  const confirmSeed=screenSeed+256;
  const extraSeed=screenSeed+EXTRA_OFFSET;
  assert(extraSeed+EXTRA_PAIRS<=2**32);
  const started=performance.now();
  const previous=screenSlates({baseline,nominees:[nominee],screenSeed,confirmSeed},sample).one;
  const baseMs=performance.now()-started;
  const next=extraDecision(previous,baseline,(leader)=>
    Array.from({length:EXTRA_PAIRS},(_,i)=>sample(leader,extraSeed+i)-sample(baseline,extraSeed+i)));
  const extraMs=performance.now()-started-baseMs;
  return {baseline,nominee,screenSeed,confirmSeed,extraSeed,previous,next,
    baseMs:Math.round(baseMs),extraMs:Math.round(extraMs),
    trajectories:previous.trajectories+(next.independent?2*EXTRA_PAIRS:0)};
}
