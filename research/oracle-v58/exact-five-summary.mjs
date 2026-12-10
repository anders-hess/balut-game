import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {summarize} from './paired-benchmark.mjs';
const data=JSON.parse(gunzipSync(readFileSync(new URL('./exact-five-results.json.gz',import.meta.url))));
const {rows,first,games}=data,D=BigInt(data.denominator);
assert.equal(D,6n**65n);
assert.equal(new Set(rows.map(r=>r.seed)).size,rows.length);
assert(rows.every(r=>r.seed>=first && r.seed<first+games));
function subset(a,b) {
  for(const die of a) {
    if(!b.includes(die)) return false;
    b=b.replace(die,'');
  }
  return true;
}
function describe(mode) {
  const positive=rows.filter(r=>BigInt(r[mode].gain)>0n);
  const types={},changes={};
  for(const {v1,[mode]:{hold}} of positive) {
    const type=subset(v1,hold)?'keep more':subset(hold,v1)?'release more':'exchange';
    types[type]=(types[type]??0)+1;
    const k=(v1||'none')+' -> '+(hold||'none');
    changes[k]=(changes[k]??0)+1;
  }
  const ranked=positive.slice().sort((a,b)=>Number(BigInt(b[mode].gain)-BigInt(a[mode].gain)));
  const gains=rows.map(r=>Number(BigInt(r[mode].gain))/Number(D));
  return {strict:positive.length,atLeast:[1,10,25].map(cents=>
    rows.filter(r=>100n*BigInt(r[mode].gain)>=BigInt(cents)*D).length),
    eligible:summarize(gains),screenedMean:gains.reduce((a,b)=>a+b,0)/games,
    types,topChanges:Object.entries(changes).sort((a,b)=>b[1]-a[1]).slice(0,5),
    largest:ranked.slice(0,3).map(r=>({seed:r.seed,dice:r.dice,v1:r.v1,hold:r[mode].hold,
      gain:Number(r[mode].gain)/Number(D)}))};
}
for(const r of rows) {
  assert(r.opt.baseBP>=r.fixed.baseBP);
  for(const m of ['fixed','opt']) {
    assert(subset(r[m].hold,r.dice)&&r[m].hold.length<5);
    assert.equal(BigInt(r[m].gain)===0n,r[m].hold===r.v1);
  }
}
const strict=r=>BigInt(r.gain)>0n;
console.log(JSON.stringify({games,eligible:rows.length,firstBaseline:rows[0],
  fixed:describe('fixed'),opt:describe('opt'),
  fixedOnly:rows.filter(r=>strict(r.fixed)&&!strict(r.opt)).length,
  optOnly:rows.filter(r=>strict(r.opt)&&!strict(r.fixed)).length,
  both:rows.filter(r=>strict(r.opt)&&strict(r.fixed)).length,
  categoryGainAtV1:summarize(rows.map(r=>r.opt.baseBP-r.fixed.baseBP))},null,2));
