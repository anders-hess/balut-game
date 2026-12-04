import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { DESIGN,signedSuccessors,successorDistribution } from './earlier-last-hold.mjs';
const scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,c==='choice'?[0,0,0,null]:[0,0,0,0]]));
const p={scorecard,currentDice:[2,2,2,2,1],rollsRemaining:1,turnsRemaining:1};
const base=successorDistribution(p,'hold:040000');
assert.equal(base.size,6);
assert([...base.values()].every(s=>s.mass===1296));
assert.deepEqual(signedSuccessors(base,base),[]);
const alt=successorDistribution(p,'hold:130000');
assert.equal(alt.size,6);
const diff=signedSuccessors(base,alt);
assert.deepEqual(diff.map(x=>[x.id,x.diff]),[['score:choice:14',-1296],['score:choice:8',1296]]);
assert.throws(()=>successorDistribution(p,'hold:000001'));

if(process.argv.includes('--frozen')){
  const {design,rows}=JSON.parse(readFileSync(new URL('./earlier-last-hold-results.json',import.meta.url)));
  assert.deepEqual(design,DESIGN);
  assert.equal(rows.length,2*DESIGN.count);
  assert.equal(new Set(rows.map(r=>r.seed)).size,rows.length);
  for(const phase of ['early','middle']){
    const xs=rows.filter(r=>r.phase===phase);
    assert.equal(xs.length,DESIGN.count);
    assert(xs.every(r=>r.position.turnsRemaining===DESIGN[phase+'Turns']&&r.position.rollsRemaining===1&&
      r.seed>=DESIGN[phase+'Seed']&&r.seed<DESIGN[phase+'Seed']+500));
  }
  for(const [i,r] of rows.entries()){
    assert(r.v1.startsWith('hold:')&&r.nominee.startsWith('hold:'));
    assert.equal(r.switched,r.feasibleGapBP>0);
    if(!r.switched){assert(!r.signed&&!r.estimated);continue;}
    assert(r.signed.every(t=>Number.isSafeInteger(t.diff)&&t.diff!==0&&t.id.startsWith('score:')));
    assert.equal(r.signed.reduce((n,t)=>n+t.diff,0),0);
    if(r.distributionTie){assert.equal(r.signed.length,0);assert(!r.estimated);continue;}
    const v=r.estimated;
    assert.equal(v.n,DESIGN.pairs);
    assert.equal(v.seedBase,DESIGN.pathSeed+i*1024);
    assert.equal(v.wins+v.ties+v.losses,v.n);
  }
}
console.log('PASS: exact score-successor masses, equal-distribution cancellation, disjoint phase sample and suffix accounting');
