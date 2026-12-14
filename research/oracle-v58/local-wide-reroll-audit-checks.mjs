import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {actionId} from './rollout-screen.mjs';
import {summarize} from './paired-benchmark.mjs';

const d=JSON.parse(readFileSync(process.argv[2]??new URL('./local-wide-reroll-audit-results.json',import.meta.url)));
assert.equal(d.denominator,String(7776n**22n));
assert.equal(d.rows.length,24);
assert.equal(new Set(d.rows.map(r=>r.seed)).size,24);
const den=Number(BigInt(d.denominator));
for(const [i,r] of d.rows.entries()){
  assert.equal(r.i,i);
  assert.equal(r.actions[0].a.type,'REROLL');
  assert(r.k===0?r.actions[0].a.held.length===2:r.actions[0].a.held.length<=1);
  assert(r.h===0?r.turnsRemaining>=22:r.turnsRemaining>=12&&r.turnsRemaining<=21);
  assert(r.actions.length>=2&&r.actions.length<=4);
  assert.equal(new Set(r.actions.map(x=>actionId(x.a))).size,r.actions.length);
  assert(r.actions.slice(1).some(x=>x.a.type==='SCORE_NOW'||x.a.held.length>r.actions[0].a.held.length));
  assert.equal(r.actions[0].test.mean,0);
  for(const [j,a] of r.actions.entries()){
    assert(r.actions[0].q-a.q>=-1e-10&&r.actions[0].q-a.q<=d.cfg.gap+1e-10);
    assert.equal(r.branches[j].reduce((s,[,w])=>s+w,0),7776);
    assert(r.branches[j].every(([idx,w])=>Number.isInteger(idx)&&idx>=0&&idx<r.labels&&Number.isInteger(w)&&w>0));
    assert(Math.abs(Number(BigInt(a.trainSum))/den/d.cfg.train-a.train.mean)<1e-12);
    assert(Math.abs(Number(BigInt(a.testSum))/den/d.cfg.test-a.test.mean)<1e-12);
  }
  assert(r.actions.every(a=>a.nominate.mean<=r.actions[r.nominee].nominate.mean));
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
console.log('Wide reroll audit: weighted outcomes, paired means, split and summaries verified');
