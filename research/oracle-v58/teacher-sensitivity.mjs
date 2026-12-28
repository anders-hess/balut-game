import assert from 'node:assert/strict';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {frozen} from './paired-card-value.mjs';
import {challenger} from './opportunity-policy.mjs';
import {stop,options} from './causal-score-panels.mjs';
import {applyScore,suffixBoundary} from './rollout-screen.mjs';
import {fairRollStream} from './paired-benchmark.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
const {guide}=cachedV1Guide(512),play=p=>frozen(p,guide);
const cache=new Map();
for(let i=0;i<4;i++){
 const turns=i%2?16:24,seed=967001000+i,{p,a}=prefix(seed,play,turns),alt=challenger(p,a);
 for(const base of [968001000,969001000]){
  const deck=new Map(),stops=[];
  for(let j=0;j<12;j++){
   const stream=fairRollStream(base+128*i+j);
   for(const act of [a,alt]){
    const card=suffixBoundary(p,act,stream,8,play),{dice,a:inc}=stop(card,8,stream[20],play);
    const fields=options(card,dice);
    const keys=fields.map(f=>{
     const after=applyScore(card,dice,f),key=JSON.stringify(after);
     if(!cache.has(key))deck.set(key,after);
     return key;
    });
    const index=fields.findIndex(f=>f.category===inc.category);assert(index>=0);
    stops.push({keys,index,fields:fields.map(f=>f.category)});
   }
  }
  const result=boundaryBatchValues(process.argv[2],[...deck.values()],7);
  assert.equal(result.denominator,7776n**21n);
  [...deck.keys()].forEach((k,j)=>cache.set(k,result.numerators[j]));
  const rows=stops.map(({keys,index,fields})=>{
   const q=keys.map(k=>cache.get(k)),best=q.reduce((b,v,j)=>v>q[b]?j:b,index);
   assert(q[best]>=q[index]);
   return {fields,index,best,q:q.map(String)};
  });
  console.log(JSON.stringify({seed,turns,base,inc:a.category,alt:alt.category,solves:deck.size,rows}));
 }
}
