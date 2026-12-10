import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {summarize} from './paired-benchmark.mjs';

const blocks=process.argv.slice(2).map(p=>JSON.parse(readFileSync(p))).sort((a,b)=>a.lo-b.lo);
assert(blocks.length>0);
const replication=process.env.ORACLE_POOLED_REPLICATION==='1';
const first=replication?3930000000:3920000000, n=replication?1024:512;
const scenarioFirst=replication?4010000000:4000000000, den=7776n**12n;
const rows=[];
for(const b of blocks) {
  assert.equal(b.first,first);
  assert.equal(b.n,n);
  assert.equal(b.scenarioFirst,scenarioFirst);
  assert.equal(b.lo,rows.length);
  assert.equal(b.rows.length,b.hi-b.lo);
  for(const r of b.rows) {
    assert.equal(r.seed,first+rows.length);
    assert.equal(r.gain,Number(BigInt(r.model)-BigInt(r.base))/Number(den));
    rows.push(r);
  }
}
assert.equal(rows.length,n);
const gains=rows.map(r=>r.gain);
const count=f=>rows.filter(f).length;
const changedByTurn=Object.fromEntries([18,17,16,15].map(t=>[t,count(r=>r.changes.some(c=>c.t===t))]));
const result={first,n,scenarioFirst:blocks[0].scenarioFirst,eligible:count(r=>r.eligible>0),
  changedGames:count(r=>r.changes.length>0),multiChangeGames:count(r=>r.changes.length>1),changedByTurn,
  wins:count(r=>r.gain>0),losses:count(r=>r.gain<0),ties:count(r=>r.gain===0),
  min:rows.reduce((a,b)=>b.gain<a.gain?b:a),max:rows.reduce((a,b)=>b.gain>a.gain?b:a),
  interval:summarize(gains)};
if(replication) result.trajectorySha256=createHash('sha256').update(JSON.stringify(rows)).digest('hex');
if(replication) result.fixedHalves=[rows.slice(0,n/2),rows.slice(n/2)].map(half=>({
  first:half[0].seed,n:half.length,wins:half.filter(r=>r.gain>0).length,
  losses:half.filter(r=>r.gain<0).length,interval:summarize(half.map(r=>r.gain))
}));
console.log(JSON.stringify(result,null,2));
