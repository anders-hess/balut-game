import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { DESIGN,forcedScore,positiveScores } from './earlier-positive-scores.mjs';
import { acceptedId,selectChallenger } from './earlier-hold-shortlist.mjs';
import { signedSuccessors } from './earlier-last-hold.mjs';
import { actionId } from './rollout-screen.mjs';
const scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,[null,null,null,null]]));
scorecard.sixes=[0,0,0,0];
const p={scorecard,currentDice:[1,1,1,4,6],rollsRemaining:0,turnsRemaining:24};
const options=positiveScores(p);
const ids=options.map(actionId);
assert(ids.includes('score:choice:13')&&ids.includes('score:fours:4'));
assert(!ids.some(id=>id.startsWith('score:sixes:')||id.endsWith(':0')));
assert.throws(()=>positiveScores({...p,rollsRemaining:1}));
const a=forcedScore(p,options.find(x=>x.category==='choice'));
const b=forcedScore(p,options.find(x=>x.category==='fours'));
assert.equal(a.get('score:choice:13').scorecard.choice.filter(x=>x!==null).length,1);
assert.deepEqual(signedSuccessors(a,b).map(({id,diff})=>[id,diff]),[
  ['score:choice:13',-7776],['score:fours:4',7776],
]);

if(process.argv.includes('--frozen')){
  const {design,rows}=JSON.parse(readFileSync(new URL('./earlier-positive-scores-results.json',import.meta.url)));
  assert.deepEqual(design,DESIGN);
  assert.equal(rows.length,2*DESIGN.count);
  assert.equal(new Set(rows.map(r=>r.seed)).size,rows.length);
  for(const [i,r] of rows.entries()){
    const phase=i<DESIGN.count?'early':'middle';
    assert.equal(r.phase,phase);
    assert(r.seed>=DESIGN[phase+'Seed']&&r.seed<DESIGN[phase+'Seed']+500);
    assert.equal(r.position.turnsRemaining,DESIGN[phase+'Turns']);
    assert.equal(r.position.rollsRemaining,0);
    assert.deepEqual([r.v1,...r.alternatives].sort(),positiveScores(r.position).map(actionId).sort());
    assert.equal(r.screen.n,DESIGN.screening);
    assert.equal(r.screen.states,r.alternatives.length+1);
    assert.equal(r.screen.seedBase,DESIGN.rootBase+i*DESIGN.pathStride);
    assert.equal(r.nominated,selectChallenger(r.alternatives,r.screen)?.id??null);
    if(r.nominated){
      assert.equal(r.confirm.n,DESIGN.confirm);
      assert.equal(r.confirm.seedBase,r.screen.seedBase+512);
    }else assert(!r.confirm);
    assert.equal(r.chosen,acceptedId(r.v1,r.nominated,r.confirm));
  }
}
console.log('PASS: closed/zero categories excluded, legal deterministic successors, disjoint screen/confirmation');
