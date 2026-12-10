import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { evaluate } from './action-bellman.mjs';
import { actionIdentity } from './action-impact-report.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { fairRollStream, summarize } from './paired-benchmark.mjs';
import { suffixBoundary } from './rollout-screen.mjs';
import { ExactBoundaryLimit } from './boundary-batch-values.mjs';

// Offline all-action estimates. The ending is exact, but the root value
// follows V1 up to it, and averages only the sampled continuations.
export function hybridActionReport(position,{tail,samples,seed,lookup}){
  assert([4,7,8].includes(tail)&&position.turnsRemaining>tail);
  assert(Number.isSafeInteger(samples)&&samples>=2&&samples<=64);
  assert(Number.isSafeInteger(seed)&&seed>=0&&seed+samples<=2**32);
  const legal=evaluate({...position,lookahead:1}).actions;
  const {guide}=cachedV1Guide(),cards=new Map();
  const ids=legal.map(()=>[]);
  for(let i=0;i<samples;i++){
    const stream=fairRollStream(seed+i);
    for(const [j,a] of legal.entries()){
      const card=suffixBoundary(position,a,stream,tail,guide);
      const key=JSON.stringify(card);
      if(!cards.has(key))cards.set(key,{index:cards.size,card});
      ids[j].push(cards.get(key).index);
    }
  }
  const {denominator,numerators}=lookup([...cards.values()].map(x=>x.card),tail);
  assert.equal(denominator,7776n**BigInt(3*tail));
  assert.equal(numerators.length,cards.size);
  assert(numerators.every(x=>typeof x==='bigint'));
  const d=denominator*BigInt(samples);
  const outcomes=legal.map((a,i)=>{
    const paths=ids[i].map(j=>numerators[j]);
    return {...actionIdentity(a), paths,sum:paths.reduce((s,n)=>s+n,0n)};
  }).sort((a,b)=>a.sum===b.sum?a.id.localeCompare(b.id):a.sum>b.sum?-1:1);
  const best=outcomes[0];
  const rows=outcomes.map(({paths,sum,...a})=>({...a,finalBP:Number(sum)/Number(d),
    marginal95:summarize(paths.map(x=>Number(x)/Number(denominator))).approx95,
    gapToLeadingEstimateBP:Number(best.sum-sum)/Number(d),
    gapPairedNominal95:summarize(best.paths.map((x,i)=>Number(x-paths[i])/Number(denominator))).approx95,
  }));
  return {
    objective:'expected-final-big-points',method:'estimated',continuation:'v1-exact-ending',
    exactTailTurns:tail,samples,seed,certifiedBest:[],
    leadingEstimateIds:outcomes.filter(a=>a.sum===best.sum).map(a=>a.id),rows,
    boundaryValueCount:cards.size,
    boundaryDigest:createHash('sha256').update(numerators.map(String).join(',')).digest('hex'),
  };
}

// Never compare some actions with exact eight and others with exact seven.
// The entire report is retried at seven on the same samples.
export function hybridEightOrSevenReport(position,opts){
  assert(position.turnsRemaining>8);
  try{
    return hybridActionReport(position,{...opts,tail:8});
  }catch(e){
    if(!(e instanceof ExactBoundaryLimit))throw e;
    return {
      ...hybridActionReport(position,{...opts,tail:7}),
      boundaryFallback:{requestedTail:8,reason:e.reason,failed:e.count,total:e.total}
    };
  }
}
