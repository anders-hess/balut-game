import assert from 'node:assert/strict';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { evaluate } from './action-bellman.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { actionId, suffixBoundary, suffixScore } from './rollout-screen.mjs';
import { boundaryBatchValues } from './boundary-batch-values.mjs';

const design={
  turns:[28,22,18], rootsPerHorizon:12, rootSeed:295000000, seedStride:1000,
  screenSeed:296000000, confirmSeed:297000000, rolloutStride:128,
  screenPaths:32, confirmPaths:64, screenTail:4, confirmTail:7,
  screenMinBP:0.10, confirmMinBP:0.05,
  positionSelection:'V1 first roll at 28; the actual V1 scoring decision at 22 or 18. One fresh game seed per board.',
  nomination:'Highest mean challenger versus V1 across all legal actions, only if point and paired nominal lower bound clear fixed thresholds',
  validation:'Independent dice paths and a seven-turn exact ending; no claimed proof, no whole-game measure.',
};
const blank=()=>Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
function root(t,seed,guide){
  const stream=fairRollStream(seed);
  const opening={turnsRemaining:28,rollsRemaining:2,scorecard:blank(),currentDice:stream[0][0]};
  if(t===28)return opening;
  // Replay to just before the target turn, then take the actual V1 scoring decision.
  const card=suffixBoundary(opening,guide(opening),stream,t,guide);
  const start={turnsRemaining:t,rollsRemaining:2,scorecard:card,currentDice:stream[28-t][0]};
  let p;
  suffixScore(start,guide(start),stream,guide,(state,a)=>{
    if(state.turnsRemaining===t&&a.type==='SCORE_NOW')p=state;
  });
  assert(p);
  return p;
}
function pairedValues(binary,position,arms,guide,paths,seed,tail){
  // Every legal arm uses the exact same innovations. Preserve first-seen
  // ordering so the bounded shared memo never changes the experimental slate.
  const boards=new Map();
  const ids=arms.map(()=>[]);
  for(let i=0;i<paths;i++){
    const stream=fairRollStream(seed+i);
    for(const [j,a] of arms.entries()){
      const card=suffixBoundary(position,a,stream,tail,guide);
      const key=JSON.stringify(card);
      if(!boards.has(key))boards.set(key,{card,i:boards.size});
      ids[j].push(boards.get(key).i);
    }
  }
  const {denominator,numerators}=boundaryBatchValues(binary,[...boards.values()].map(x=>x.card),tail);
  return {denominator, values:ids.map(xs=>xs.map(i=>numerators[i])), distinctExactValues:boards.size};
}
function pairedStats(a,b,d){
  return summarize(a.map((x,i)=>Number(x-b[i])/Number(d)));
}
function audit(binary,{turns,seed,index}){
  const start=performance.now();
  const {guide}=cachedV1Guide();
  const position=root(turns,seed,guide);
  const baseline=actionId(guide(position));
  const legal=evaluate({...position,lookahead:1}).actions;
  const n=legal.findIndex(a=>a.id===baseline);
  assert(n>=0);
  const screenSeed=design.screenSeed+index*design.rolloutStride;
  const confirmSeed=design.confirmSeed+index*design.rolloutStride;
  assert(screenSeed+design.screenPaths<confirmSeed);
  const s=pairedValues(binary,position,legal,guide,design.screenPaths,screenSeed,design.screenTail);
  const ranks=legal.map((a,j)=>({id:a.id,index:j,...pairedStats(s.values[j],s.values[n],s.denominator)}))
    .sort((a,b)=>b.mean-a.mean||a.id.localeCompare(b.id));
  const top=ranks.find(x=>x.index!==n);
  const screen=top?{id:top.id,mean:top.mean,approx95:top.approx95}:null;
  const nominated=top&&top.mean>=design.screenMinBP&&(top.approx95?.[0]??-Infinity)>0;
  let confirm=null, confirmed=false;
  if(nominated){
    const c=pairedValues(binary,position,[legal[n],legal[top.index]],guide,
      design.confirmPaths,confirmSeed,design.confirmTail);
    confirm={id:top.id,...pairedStats(c.values[1],c.values[0],c.denominator),distinctExactValues:c.distinctExactValues};
    confirmed=confirm.mean>=design.confirmMinBP&&(confirm.approx95?.[0]??-Infinity)>0;
  }
  return {turns,seed,index,position,baseline,legalActions:legal.length,screenSeed,confirmSeed,
    distinctScreenValues:s.distinctExactValues,screen,nominated:Boolean(nominated),confirm,confirmed,
    elapsedMs:performance.now()-start};
}
if(isMainThread){
  const binary=process.argv[2]; assert(binary);
  const ins=design.turns.flatMap((turns,g)=>Array.from({length:design.rootsPerHorizon},(_,j)=>
    ({turns,seed:design.rootSeed+g*design.seedStride+j,index:g*design.rootsPerHorizon+j})));
  const count=8;
  const rows=(await Promise.all(Array.from({length:count},(_,i)=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{binary,chunk:ins.filter((_,k)=>k%count===i)}});
    w.once('message',resolve); w.once('error',reject);
    w.once('exit',code=>{if(code!==0)reject(new Error('worker exit '+code));});
  })))).flat().sort((a,b)=>a.index-b.index);
  assert.equal(rows.length,ins.length);
  const groups=Object.fromEntries(design.turns.map(t=>{
    const r=rows.filter(x=>x.turns===t),sum=f=>r.reduce((s,x)=>s+f(x),0);
    return [t,{roots:r.length,legalActions:sum(x=>x.legalActions),
      screenValues:sum(x=>x.distinctScreenValues),nominated:sum(x=>x.nominated),
      confirmValues:sum(x=>x.confirm?.distinctExactValues??0),confirmed:sum(x=>x.confirmed),
      positiveUnfiltered:sum(x=>x.screen?.mean>0)}];
  }));
  console.log(JSON.stringify({design,groups,rows},null,2));
}else{
  const {binary,chunk}=workerData;
  parentPort.postMessage(chunk.map(r=>{
    const x=audit(binary,r);
    console.error('completed',x.turns,x.seed,x.nominated,x.confirmed);
    return x;
  }));
}
