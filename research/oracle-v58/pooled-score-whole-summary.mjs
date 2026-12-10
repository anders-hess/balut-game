import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {summarize} from './paired-benchmark.mjs';

const blocks=process.argv.slice(2).map(p=>JSON.parse(readFileSync(p))).sort((a,b)=>a.lo-b.lo);
assert(blocks.length>0);
const first=3920000000,n=512,den=7776n**12n;
const rows=[];
for(const b of blocks) {
  assert.equal(b.first,first);
  assert.equal(b.n,n);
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
console.log(JSON.stringify(result,null,2));
