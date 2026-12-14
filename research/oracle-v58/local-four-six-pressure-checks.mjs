import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {summarize} from './paired-benchmark.mjs';

const d=JSON.parse(readFileSync(process.argv[2]??new URL('./local-four-six-pressure-results.json',import.meta.url)));
assert.equal(d.denominator,String(7776n**22n));
assert.equal(d.rows.length,16);
assert.equal(new Set(d.rows.map(r=>r.seed)).size,16);
for(const [i,r] of d.rows.entries()){
  assert.equal(r.i,i);
  assert(r.dice.includes(4)&&r.dice.includes(6));
  assert.deepEqual(r.actions.map(x=>x.a.held[0]),r.k===0?[4,6]:[6,4]);
  assert(r.rows46.every(x=>x.length===4&&x.includes(null)));
  assert(r.h===0?r.turnsRemaining>=22:r.turnsRemaining>=12&&r.turnsRemaining<=21);
  assert.equal(r.actions[0].test.mean,0);
  assert.equal(r.v1Delta,r.actions[1].q-r.actions[0].q);
  assert(r.v1Delta>=-d.cfg.gap-1e-10&&r.v1Delta<=1e-10);
  assert.equal(r.quotaPick,Number(r.v1Delta+r.quotaDelta>d.cfg.quotaGate));
  for(let j=0;j<2;j++){
    assert.equal(r.branches[j].reduce((s,[,w])=>s+w,0),7776);
    assert(r.branches[j].every(([idx,w])=>Number.isInteger(idx)&&idx>=0&&idx<r.labels&&Number.isInteger(w)&&w>0));
    const a=r.actions[j];
    assert(Math.abs(Number(BigInt(a.trainSum))/Number(BigInt(d.denominator))/d.cfg.train-a.train.mean)<1e-12);
    assert(Math.abs(Number(BigInt(a.testSum))/Number(BigInt(d.denominator))/d.cfg.test-a.test.mean)<1e-12);
  }
  assert.equal(r.pick,r.eligible&&r.lower>d.confirmMin?r.nominee:0);
}
assert.equal(d.endpoints,d.rows.reduce((s,r)=>s+r.endpoints,0));
for(const [h,phase] of ['opening','midgame','combined'].entries()){
  const rows=d.rows.filter(r=>h===2||r.h===h);
  const x=d.summary[phase];
  for(const [report,key] of [['confirmed','pick'],['naive','raw'],['quota','quotaPick']]){
    assert.equal(x[report].changes,rows.filter(r=>r[key]>0).length);
    if(x[report].changes)assert.deepEqual(x[report].acrossRoots,summarize(rows.map(r=>r.actions[r[key]].test.mean)));
  }
}
console.log('4/6 pressure audit: arm orientation, weights, quota gate and held-out means verified');
