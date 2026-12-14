import assert from 'node:assert/strict';
import fs from 'node:fs';
const r=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
assert(r.cfg.rootBase+2048<r.cfg.suffixBase);
assert.equal(r.rows.length,32);
assert.equal(new Set(r.rows.map(x=>x.seed)).size,r.rows.length);
assert.equal(r.endpoints,r.rows.reduce((s,x)=>s+x.endpoints,0));
for(const [i,x] of r.rows.entries()){
  assert.equal(x.i,i);
  assert(x.branches.every(arm=>arm.reduce((s,[z,w])=>{
    assert(z>=0&&z<x.labels&&w>0&&Number.isInteger(w));
    return s+w;
  },0)===36));
  for(const a of x.actions){
    assert(Math.abs((a.nominate.mean+a.confirm.mean)/2-a.train.mean)<1e-12);
    for(const k of ['train','test']){
      const exact=Number(BigInt(a[k+'Sum']))/Number(BigInt(r.denominator))/r.cfg[k];
      assert(Math.abs(exact-a[k].mean)<1e-12);
    }
  }
  const a=x.actions[x.nominee];
  assert(a.nominate.mean===Math.max(...x.actions.map(z=>z.nominate.mean)));
  const conf=a.confirm;
  const se=conf.approx95?(conf.approx95[1]-conf.mean)/1.96:0;
  assert.equal(x.eligible,a.nominate.mean>=r.nominateMin);
  assert.equal(x.lower,conf.mean-r.oneSidedZ*se);
  assert.equal(x.pick,x.eligible&&x.lower>r.confirmMin?x.nominee:0);
}
console.log('32 distinct roots; exact weights, paired partitions, and cold-check provenance validated.');
