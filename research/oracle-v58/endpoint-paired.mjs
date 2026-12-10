import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {fairRollStream,summarize} from './paired-benchmark.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {stop} from './causal-score-panels.mjs';
import {applyScore} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const d4=7776n**12n,d7=7776n**21n,scale=d7/d4;
const contrasts={opening:[-1,1,0,0],middle:[-1,0,1,0],both:[-1,0,0,1],
  middleGivenOpening:[0,-1,0,1],interaction:[1,-1,-1,1]};
const fresh=4030000000;
export function pairedEndpoints(binary,row,cards,indices,stream,i) {
  function bValues(rolls) {
    const ends=cards.map(initial=>{
      let card=initial;
      const {guide}=cachedV1Guide(64);
      for(let t=7;t>=5;t--) {
        const {dice,a}=stop(card,t,rolls[28-t],guide);
        card=applyScore(card,dice,a);
      }
      return card;
    });
    const q=boundaryBatchValues(binary,ends,4);
    assert.equal(q.denominator,d4);
    return indices.map(j=>String(q.numerators[j]));
  }
  const b=bValues(stream);
  const panel=i<16?Array.from({length:8},(_,j)=>bValues(fairRollStream(fresh+8*i+j))):[];
  return {...row,cards,indices,b,panel};
}
function contrast(nums,weights) {
  return nums.reduce((s,v,j)=>s+BigInt(v)*BigInt(weights[j]),0n);
}
function stats(nums,den) {
  const x=nums.map(v=>Number(v)/Number(den));
  return {...summarize(x),wins:nums.filter(v=>v>0n).length,losses:nums.filter(v=>v<0n).length,
    ties:nums.filter(v=>v===0n).length,material:nums.filter(v=>4n*(v<0n?-v:v)>=den).length};
}
function compare(rows,k) {
  const out={};
  for(const [label,w] of Object.entries(contrasts)) {
    const a=rows.map(r=>contrast(r.nums,w));
    const b=rows.map(r=>k===1?contrast(r.b,w):r.panel.reduce((s,v)=>s+contrast(v,w),0n));
    const mult=BigInt(k);
    const diff=a.map((v,j)=>mult*v-b[j]*scale);
    out[label]={A:stats(a,d7),B:stats(b,mult*d4),delta:stats(diff,mult*d7)};
  }
  return out;
}
export function audit(rows) {
  const old=JSON.parse(gunzipSync(readFileSync(new URL('./combined-seven-results.json.gz',import.meta.url))));
  assert.equal(rows.length,64);
  rows.forEach((r,i)=>{
    const {cards,indices,b,panel,...legacy}=r;
    assert.deepEqual(legacy,old.rows[i]);
    assert.equal(indices.length,4);
    assert.equal(b.length,4);
    assert.equal(panel.length,i<16?8:0);
    assert(indices.every(j=>Number.isInteger(j)&&j>=0&&j<cards.length));
    for(const card of cards) assert.equal(Object.values(card).flat().filter(v=>v===null).length,7);
  });
  const main=compare(rows,1),subset=rows.slice(0,16);
  for(const k of Object.keys(contrasts)) assert.equal(main[k].A.mean,old.stats[k].mean);
  const arms=Object.fromEntries(['v1','opening','middle','both'].map((arm,j)=>[arm,
    stats(rows.map(r=>BigInt(r.nums[j])-scale*BigInt(r.b[j])),d7)]));
  return {main,arms,first16Actual:compare(subset,1),first16Fresh:compare(subset,8),fresh,rows};
}
