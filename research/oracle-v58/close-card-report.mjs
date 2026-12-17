import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {actionId} from './rollout-screen.mjs';
import {summarize} from './paired-benchmark.mjs';
const {rows}=JSON.parse(readFileSync(process.argv[2],'utf8'));
const {guide}=cachedV1Guide(512);
assert.equal(new Set(rows.map(r=>r.seed)).size,12);
for(const r of rows){
 assert.equal(r.mat.length,12);
 assert(r.mat.every(v=>v.length===6&&v.every(Number.isFinite)));
 const v1=guide(r.p);
 assert.equal(v1.type,r.a.type);
 if(v1.type==='REROLL')assert.equal(actionId(v1),actionId(r.a));
 console.log(r.seed,r.phase,r.kind,actionId(v1),actionId(r.a),actionId(r.b),r.challenger.mean,r.challenger.approx95);
}
for(const group of ['all','opening','midgame','hold','timing']){
 const sel=rows.filter(r=>group==='all'||r.phase===group||r.kind===group);
 console.log(group,JSON.stringify({n:sel.length,switches:sel.filter(r=>r.switches).length,
  effect:summarize(sel.map(r=>r.effect)),forced:summarize(sel.map(r=>r.challenger.mean))}));
}
