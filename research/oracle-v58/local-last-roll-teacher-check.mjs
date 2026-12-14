import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {actionId} from './rollout-screen.mjs';
const a=JSON.parse(readFileSync(process.argv[2]??new URL('./local-last-roll-teacher-results.json',import.meta.url)));
assert.equal(a.rows.length,4*a.cfg.rootsPerStratum);
assert.equal(new Set(a.rows.map(r=>r.seed)).size,a.rows.length);
for(const r of a.rows){
  assert.equal(new Set(r.actions.map(x=>actionId(x.a))).size,r.actions.length);
  assert.equal(r.labels[0].train.mean,0);
  assert.equal(r.labels[0].test.mean,0);
  for(const key of ['train','test']){
    const v=b=>b.reduce((s,[z,w])=>s+r.labels[z][key].mean*w/36,0);
    for(let i=0;i<r.actions.length;i++){
      assert.equal(r.branches[i].reduce((s,[,w])=>s+w,0),36);
      assert(Math.abs(v(r.branches[i])-v(r.branches[0])-r.actions[i][key].mean)<1e-12);
    }
  }
  const i=r.actions.reduce((best,a,i)=>a.train.mean>r.actions[best].train.mean?i:best,0);
  assert.equal(r.pick,r.actions[i].train.mean>=a.cfg.margin?i:0);
}
console.log('Verified exact branch weights, paired terminal-to-action means and training-only selections on '+a.rows.length+' roots.');
