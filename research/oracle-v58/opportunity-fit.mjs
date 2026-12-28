import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {frozen} from './paired-card-value.mjs';
import {applyScore,suffixBoundary} from './rollout-screen.mjs';
import {fairRollStream} from './paired-benchmark.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {predict,trainRidge} from './afterstate-score-model.mjs';
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const {guide}=cachedV1Guide(512),play=p=>frozen(p,guide);
import {contrast,challenger} from './opportunity-policy.mjs';
const archive=JSON.parse(readFileSync(new URL('./aftercard-reference-results.json',import.meta.url)));
const train=archive.roots.map(r=>{
 const y=[...r.first.differences,...r.control.differences];assert.equal(y.length,64);
 assert.deepEqual(r.aftercards,[r.base,r.alt].map(a=>applyScore(r.p.scorecard,r.p.currentDice,a)));
 return {seed:r.seed,x:contrast(r.aftercards),y:mean(y),w:1};
});

for(const [split,n,base,streams,paths] of [['train',8,962001000,963001000,64],['test',12,964001000,965001000,32]]){
 const model=split==='test'?trainRidge(train,1):null;
 if(model) console.log(JSON.stringify({model}));
 for(let i=0;i<n;i++){
  const seed=base+i,turns=i%2?16:24,{p,a}=prefix(seed,play,turns);
  const alt=challenger(p,a);
  const actions=[a,alt],cards=actions.map(c=>applyScore(p.scorecard,p.currentDice,c)),x=contrast(cards);
  const forecast=model?predict(model,x):null,change=model!==null&&forecast>0;
  if(model)assert(Math.abs(forecast+predict(model,contrast([...cards].reverse())))<1e-12);
  const deck=[],idx=new Map(),pairs=[];
  for(let j=0;j<paths;j++){
   const stream=fairRollStream(streams+i*128+j);
   pairs.push(actions.map(c=>{
    const card=suffixBoundary(p,c,stream,7,play),key=JSON.stringify(card);
    if(!idx.has(key)){idx.set(key,deck.length);deck.push(card);}return idx.get(key);
   }));
  }
  const q=boundaryBatchValues(process.argv[2],deck,7);
  const labels=pairs.map(([a,b])=>Number(q.numerators[b]-q.numerators[a])/Number(q.denominator));
  if(split==='train')train.push({seed,x,y:mean(labels),w:1});
  console.log(JSON.stringify({split,seed,turns,inc:a.category,alt:alt.category,x,forecast,change,labels}));
 }
}
