import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyScore} from './rollout-screen.mjs';
import {predict,trainRidge} from './afterstate-score-model.mjs';
import {interaction} from './two-hand-assignment.mjs';
import {row} from './category-competition.mjs';
const read=f=>JSON.parse(readFileSync(f)),cache=new Map();
function extra(r,a){
 const card=applyScore(r.p.scorecard,r.p.currentDice,a),key=JSON.stringify(card);
 if(!cache.has(key))cache.set(key,interaction(card));
 return cache.get(key);
}
function design(r,a,paths){
 const b=row(r,a,paths);
 return {...b,x:[...b.x,...b.j],z:extra(r,a)-extra(r,r.base)};
}
const archive=read('paired-card-value-train.json').map(r=>design(r,r.other,r.values));
const models=[false,true].map(m=>trainRidge(archive.map(r=>({x:m?[...r.x,r.z]:r.x,y:r.label-r.margin,w:1})),.25));
const raw=read(process.argv[2]);
const results=raw.roots.map(r=>{
 const b=design(r,r.alt,r.control.differences);
 assert(archive.every(a=>a.seed!==r.seed&&a.key!==b.key));
 const predictions=models.map((m,i)=>b.margin+predict(m,i?[...b.x,b.z]:b.x));
 return {seed:r.seed,phase:r.phase,base:r.base.category,alt:r.alt.category,scratch:r.alt.smallPoints===0,
  v1:r.v1.category,z:b.z,label:b.label,v1Gain:r.control.v1Differences.reduce((a,b)=>a+b,0)/r.control.v1Differences.length,
  predictions,switches:predictions.map(v=>v>.05)};
});
console.log(JSON.stringify({fitN:archive.length,models,counts:raw.counts,results}));
