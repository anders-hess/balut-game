import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {summarize} from './paired-benchmark.mjs';
const [a,b]=process.argv.slice(2).map(p=>JSON.parse(readFileSync(p)));
assert(!a.cfg.flexible&&b.cfg.flexible);
assert.equal(a.cfg.base,b.cfg.base);
assert.equal(a.cfg.games,b.cfg.games);
assert.equal(a.denominator,b.denominator);
assert.equal(a.paired.length,a.cfg.games);
assert.equal(a.paired.length,b.paired.length);
const d=Number(a.denominator);
const {paired:x,...dedicated}=a,{paired:y,...flexible}=b;
const incremental=Object.fromEntries(['opening','midgame','combined'].map((m,j)=>{
  const change=x.map((r,i)=>Number(BigInt(y[i][j])-BigInt(r[j]))/d);
  assert(Math.abs(summarize(change).mean-(b.summary[m].gaps.mean-a.summary[m].gaps.mean))<1e-12);
  return [m,{differs:change.filter(v=>v!==0).length,gap:summarize(change)}];
}));
console.log(JSON.stringify({dedicated,flexible,flexibleMinusDedicated:incremental},null,2));
