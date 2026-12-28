import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {frozen} from './paired-card-value.mjs';
import {contrast,choose,challenger} from './opportunity-policy.mjs';
import {applyScore} from './rollout-screen.mjs';
import {trainRidge,predict} from './afterstate-score-model.mjs';
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const rows=read('./opportunity-fit-results.jsonl').trim().split('\n').map(JSON.parse);
const model=JSON.parse(read('./opportunity-weights.json'));
const avg=a=>a.reduce((s,v)=>s+v,0)/a.length;
const train=JSON.parse(read('./aftercard-reference-results.json')).roots.map(r=>({x:contrast(r.aftercards),y:avg([...r.first.differences,...r.control.differences]),w:1}));
const {guide}=cachedV1Guide(512);
for(const r of rows){
 if(r.model){assert.deepEqual(trainRidge(train,1),model);assert.deepEqual(r.model,model);continue;}
 const {p,a}=prefix(r.seed,q=>frozen(q,guide),r.turns);
 const pair=[a,challenger(p,a)].map(c=>applyScore(p.scorecard,p.currentDice,c));
 assert.deepEqual(contrast(pair),r.x);
 if(r.split==='train')train.push({x:r.x,y:avg(r.labels),w:1});
 else{
  assert.equal(predict(model,r.x),r.forecast);
  assert.equal(choose(model,p,a).category,r.change?r.alt:r.inc);
 }
}
console.log('Reproduced model, features and decisions from archived paired labels.');
