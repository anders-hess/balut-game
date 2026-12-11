import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recommend} from '../../src/logic/oracle/index.js';
import {fairRollStream} from './paired-benchmark.mjs';
import {actionId,suffixBoundary} from './rollout-screen.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {options} from './causal-score-panels.mjs';
import {pooledPick} from './pooled-score-pick.mjs';
import {pickScoring} from './afterstate-score-policy.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const rows=readFileSync(new URL('./integrated-v1-replication-results.jsonl',import.meta.url),'utf8').trim().split('\n').map(JSON.parse);
assert.equal(rows.length,128);
const data=rows.flatMap(r=>{
  const early=r.candidate.changes.filter(([t])=>t>=15);
  return early.length?[{r,early,diff:BigInt(r.candidate.endpoint)-BigInt(r.window.endpoint)}]:[];
}).sort((a,b)=>a.diff<b.diff?-1:a.diff>b.diff?1:a.r.seed-b.r.seed);
const middle=Math.floor((data.length-1)/2);
const groups=[['worst',data[0]],['worst',data[1]],['center',data[middle]],['center',data[middle+1]],
  ['best',data.at(-2)],['best',data.at(-1)]];
assert(data.length>=8&&new Set(groups.map(x=>x[1].r.seed)).size===6);
const [binary,indexText]=process.argv.slice(2),i=Number(indexText);
assert(Number.isInteger(i)&&i>=0&&i<6);
const [group,{r,early,diff}]=groups[i];
const [t,vId,newId]=early[0];
assert([[15,18],[22,24]].some(([lo,hi])=>lo<=t&&t<=hi));
const {guide}=cachedV1Guide(384);
const {p,a:base}=prefix(r.seed,guide,t);
assert.equal(actionId(base),vId);
assert.equal(actionId(recommend(p).actions[0]),vId);
const optionsPositive=options(p.scorecard,p.currentDice).filter(a=>a.score>0);
const b=t>=22?pickScoring({scorecard:p.scorecard,currentDice:p.currentDice},base).choice:
  pooledPick(binary,optionsPositive,base,p.scorecard,p.currentDice,t,4237841000+64*(r.seed-4258841000)+16*(18-t),guide);
assert.equal(actionId(b),newId);
assert(base.smallPoints>0&&(b.smallPoints??b.score)>0);
function endpointPair(seed,check=false) {
  const stream=fairRollStream(seed);
  const cards=[base,b].map(a=>suffixBoundary(p,a,stream,7,guide));
  const result=boundaryBatchValues(binary,cards,7,{cap:100000,timeout:120000});
  assert.equal(result.denominator,7776n**21n);
  if(check) assert.deepEqual(boundaryBatchValues(binary,cards,7,{mode:'cold'}),result);
  return String(result.numerators[1]-result.numerators[0]);
}
const original=endpointPair(r.seed,true);
const first=4237851000+32*i, count=24;
const gains=Array.from({length:count},(_,j)=>endpointPair(first+j));
console.log(JSON.stringify({seed:r.seed,group,t,early,dice:p.currentDice,rollsRemaining:p.rollsRemaining,
  recordedDiff:String(diff),original,first,count,eligible:data.length,gains}));
