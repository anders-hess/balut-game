import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {summarize} from './paired-benchmark.mjs';

const d=JSON.parse(readFileSync(process.argv[2]??new URL('./local-first-roll-commitment-results.json',import.meta.url)));
assert.equal(d.denominator,String(7776n**23n));
assert.equal(d.rows.length,12);
assert.equal(new Set(d.rows.map(r=>r.seed)).size,12);
for(const [i,r] of d.rows.entries()){
  assert.equal(r.i,i);
  assert(r.h===0?r.turnsRemaining>=22:r.turnsRemaining>=12&&r.turnsRemaining<=21);
  const a=r.actions.map(x=>x.a.held);
  assert(a[0].length>=2&&a[0].length<=3);
  assert.equal(a[1].length-a[0].length,r.k===0?1:-1);
  for(const v of [1,2,3,4,5,6]){
    const count=x=>x.filter(w=>w===v).length;
    assert(a.every(h=>count(h)<=count(r.dice)));
    assert(r.k===0?count(a[1])>=count(a[0]):count(a[0])>=count(a[1]));
  }
  assert(r.actions[0].q-r.actions[1].q<=d.cfg.gap+1e-10);
  assert.equal(r.actions[0].test.mean,0);
  for(let j=0;j<2;j++){
    assert.equal(r.branches[j].reduce((s,[,w])=>s+w,0),7776**2);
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
  for(const [report,key] of [['confirmed','pick'],['naive','raw']]){
    assert.equal(x[report].changes,rows.filter(r=>r[key]>0).length);
    if(x[report].changes)assert.deepEqual(x[report].acrossRoots,summarize(rows.map(r=>r.actions[r[key]].test.mean)));
  }
}
console.log('First-roll commitments: held multisets, exact masses and splits verified');
