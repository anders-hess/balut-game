import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { asScore, breakDown, LENGTH, pairedStats, SEED_BASE } from './midgame-gate-audit.mjs';

assert.deepEqual(asScore('score:choice:24'),{type:'SCORE_NOW',category:'choice',score:24});
assert.throws(()=>asScore('score:fours:0'));
assert.throws(()=>asScore('hold:000000'));
const seq=(a,b)=>Array.from({length:512},(_,i)=>i%2?a:b);
assert.equal(pairedStats(seq(1,2)).verdict,'POSITIVE');
assert.equal(pairedStats(seq(-1,-2)).verdict,'NEGATIVE');
assert.equal(pairedStats(seq(-1,1)).verdict,'UNRESOLVED');
assert.equal(pairedStats(seq(1,1)).familyInterval,null);
assert.throws(()=>pairedStats([1.5,2]));
const read=(f)=>JSON.parse(readFileSync(new URL('./'+f,import.meta.url)));
if(process.argv.includes('--frozen')){
  const original=read('midgame-score-paired-results.json').pairs.filter(p=>p.diagnostic.screened);
  const x=read('midgame-gate-audit-results.json');
  assert.equal(x.nPerRoot,LENGTH);
  assert.equal(x.rows.length,original.length);
  assert.equal(x.rows.length,14);
  for(const [i,row] of x.rows.entries()){
    const frozen=original[i];
    const prior=frozen.diagnostic.screened;
    assert.equal(row.gameSeed,frozen.seed);
    assert.equal(row.baseline,prior.baseline);
    assert.equal(row.challenger,prior.nominee);
    assert.equal(row.seedBase,SEED_BASE+i*1024);
    assert(row.seedBase>prior.screenSeed+512);
    assert.equal(row.deltas.length,LENGTH);
    assert.deepEqual(row.stats,pairedStats(row.deltas));
    assert.deepEqual(row.first128,pairedStats(row.deltas.slice(0,128)));
    assert.equal(row.previous,frozen.changed?'ACCEPTED':prior.screen.confirmed?'CONFIRM_REJECT':'WITHDRAWN');
  }
  assert.deepEqual(x.summary,breakDown(x.rows));
}
console.log('PASS: replay action identity, new seed windows and paired interval accounting');
