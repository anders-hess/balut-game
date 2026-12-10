import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {summarize} from './paired-benchmark.mjs';
const data=JSON.parse(readFileSync(new URL('./hold-consensus-results.json',import.meta.url)));
const {rows,rootBase,continuationBase,tried}=data;
assert.equal(rows.length,48);
const seeds=new Set();
for(let i=0;i<tried;i++) seeds.add(rootBase+i);
for(const r of rows) {
  assert(seeds.has(r.rootSeed) && r.rootSeed>=rootBase && r.rootSeed<rootBase+tried);
  assert.equal(r.consensus,r.a===r.b?r.a:r.v1);
  if(r.a===r.b) assert.equal(r.pool,r.a);
  for(const rule of ['consensus','pool']) {
    if(r[rule]===r.v1) assert.equal(r[rule+'Gain'],0);
  }
  if(r.pool===r.consensus) assert.equal(r.poolGain,r.consensusGain);
  for(let j=0;j<24;j++) {
    const seed=continuationBase+(r.rootSeed-rootBase)*32+j;
    assert(!seeds.has(seed)&&seed<2**32);
    seeds.add(seed);
  }
}
for(const rule of ['consensus','pool']) {
  const gains=rows.map(r=>r[rule+'Gain']);
  assert.deepEqual(data[rule],{switches:rows.filter(r=>r[rule]!==r.v1).length,
    wins:gains.filter(x=>x>0).length,losses:gains.filter(x=>x<0).length,...summarize(gains)});
}
assert.deepEqual(data.paired,summarize(rows.map(r=>r.consensusGain-r.poolGain)));
console.log('PASS: paired summaries, decisions and disjoint seeds');
