import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {summarize} from './paired-benchmark.mjs';

const data=JSON.parse(gunzipSync(readFileSync(new URL('./hold-label-noise.json.gz',import.meta.url))));
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
const average=rows=>rows[0].map((_,i)=>mean(rows.map(r=>r[i])));
function best(values,baseline) {
  return values.reduce((winner,q,i)=>q>values[winner]?i:winner,baseline);
}
assert.equal(best([0,0,0],1),1);
assert.deepEqual(average([[0,1],[0,3]]),[0,2]);
const seedSet=new Set();
function register(seed) {
  assert(Number.isSafeInteger(seed)&&seed>=0&&seed<2**32&&!seedSet.has(seed));
  seedSet.add(seed);
}
for (const root of [...data.roots,...data.exact]) {
  register(root.rootSeed);
  const legal=uniqueSubsets(root.dice).filter(h=>h.length<5).map(h=>h.join(''));
  assert.deepEqual(root.holds,legal);
  assert.equal(Object.values(root.card).flat().filter(v=>v===null).length,root.turnsRemaining);
  assert.equal(root.samples.length,root.turnsRemaining===5?1:16);
  root.samples.forEach((row,j)=>{
    if(root.firstContinuation!==null) register(root.firstContinuation+j);
    assert(row.length===legal.length&&row.every(Number.isFinite)&&row[root.baseline]===0);
  });
}
assert.deepEqual(data.panels,[4,4,8]);
function measure(root,k) {
  const {samples,baseline}=root;
  const a=best(average(samples.slice(0,k)),baseline);
  const b=best(average(samples.slice(4,4+k)),baseline);
  const h=average(samples.slice(8));
  const gain=(h[a]+h[b])/2;
  return {agree:Number(a===b),gain,regret:Math.max(...h)-gain};
}
// The first selectors disagree; four draws reverse A. H favors action 1.
const toy={baseline:0,samples:[
  [0,3],[0,-2],[0,-2],[0,-2], [0,-1],[0,-1],[0,-1],[0,-1],
  ...Array.from({length:8},()=>[0,4])
]};
assert.deepEqual(measure(toy,1),{agree:0,gain:2,regret:2});
assert.deepEqual(measure(toy,4),{agree:1,gain:0,regret:4});
const paired=data.roots.map(r=>[measure(r,1),measure(r,4)]);
function report(i) {
  return {topAgreement:mean(paired.map(p=>p[i].agree)),gainVsV1:summarize(paired.map(p=>p[i].gain)),
    empiricalRegret:summarize(paired.map(p=>p[i].regret))};
}
const exactGaps=data.exact.map(r=>Math.max(...r.samples[0]));
console.log(JSON.stringify({roots:paired.length,one:report(0),four:report(1),
  agreementChange:summarize(paired.map(([one,four])=>four.agree-one.agree)),
  regretReduction:summarize(paired.map(([one,four])=>one.regret-four.regret)),
  exactFiveTurns:{roots:exactGaps.length,strictImprovements:exactGaps.filter(v=>v>0).length,
    bestHoldGainVsV1:summarize(exactGaps)}},null,2));
