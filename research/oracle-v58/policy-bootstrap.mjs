import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cardFeatures} from './paired-card-value.mjs';
import {predict} from './afterstate-score-model.mjs';
import {applyScore,suffixBoundary} from './rollout-screen.mjs';
import {fairRollStream} from './paired-benchmark.mjs';
const model=JSON.parse(readFileSync(new URL('./paired-card-value-results.json',import.meta.url))).models.shared;
const value=card=>predict(model,cardFeatures(card));
const empty=card=>Object.values(card).flat().filter(x=>x===null).length;
export function forecast(r,i,play){
 const choices=[r.base,r.alt],n=64,margin=.05,seed=946501000+i*128;
 const after=choices.map(a=>applyScore(r.p.scorecard,r.p.currentDice,a));
 const immediate=value(after[1])-value(after[0]),paths=[];
 for(let j=0;j<n;j++){
  const stream=fairRollStream(seed+j);
  const q=choices.map((a,k)=>{
   if(!j)assert.deepEqual(suffixBoundary(r.p,a,stream,r.p.turnsRemaining-1,play),after[k]);
   const board=suffixBoundary(r.p,a,stream,r.p.turnsRemaining-3,play);
   assert.equal(empty(board),empty(after[k])-2);
   return value(board);
  });
  paths.push(q[1]-q[0]);
 }
 const bootstrap=paths.reduce((a,b)=>a+b,0)/n;
 return {seed,n,margin,immediate,bootstrap,paths,switches:[immediate>margin,bootstrap>margin]};
}
