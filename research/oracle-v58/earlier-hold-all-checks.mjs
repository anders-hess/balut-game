import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DESIGN,compareSlates } from './earlier-hold-all.mjs';
import { uniqueSubsets } from '../../src/logic/oracle/probabilities.js';
import { actionId } from './rollout-screen.mjs';
const a='original',choices=['a','b','c','d'];
const view=means=>({scores:means.map((mean,i)=>({id:choices[i],mean,approx95:[mean-.05,mean+.05]}))});
let called=[];
const conf=id=>{called.push(id);return {verdict:id==='d'?'UNRESOLVED':'POSITIVE'};};
const split=compareSlates(a,choices,view([.20,.10,-.1,.30]),conf);
assert.deepEqual(split.short,{nominated:'a',chosen:'a'});
assert.deepEqual(split.all,{nominated:'d',chosen:'original'});
assert.deepEqual(called,['d','a']);
called=[];
compareSlates(a,choices,view([.30,.10,-.1,.20]),conf);
assert.deepEqual(called,['a']);
assert.throws(()=>compareSlates(a,['a','a'],view([.3,.3]),conf));

if(process.argv.includes('--frozen')){
  const load=f=>JSON.parse(readFileSync(new URL(f,import.meta.url)));
  const prior=new Set(load('./earlier-hold-shortlist-results.json').rows.map(r=>r.seed));
  const {design,rows}=load('./earlier-hold-all-results.json');
  assert.deepEqual(design,DESIGN);
  assert.equal(rows.length,2*DESIGN.count);
  assert.equal(new Set(rows.map(r=>r.seed)).size,rows.length);
  for(const [i,r] of rows.entries()){
    const phase=i<DESIGN.count?'early':'middle';
    assert.equal(r.phase,phase);
    assert(!prior.has(r.seed)&&r.seed>=DESIGN[phase+'Seed']&&r.seed<DESIGN[phase+'Seed']+500);
    assert.equal(r.position.turnsRemaining,DESIGN[phase+'Turns']);
    assert.equal(r.position.rollsRemaining,1);
    const ids=uniqueSubsets(r.position.currentDice).filter(held=>held.length<5)
      .map(held=>actionId({type:'REROLL',held})).filter(id=>id!==r.v1).sort();
    assert.deepEqual(r.choices.slice().sort(),ids);
    assert.equal(r.screen.n,DESIGN.screening);
    assert.equal(r.screen.seedBase,DESIGN.rootBase+i*DESIGN.pathStride);
    assert.deepEqual(r.arms,compareSlates(r.v1,r.choices,r.screen,id=>{
      const c=r.arms.reports[id];
      assert.equal(c.n,DESIGN.confirm);
      assert.equal(c.seedBase,r.screen.seedBase+512);
      return c;
    }));
  }
}
console.log('PASS: independent full legal-hold set, nested slates, shared screening and distinct confirmation');
