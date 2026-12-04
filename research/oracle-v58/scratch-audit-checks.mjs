import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { exactScratchGrades,legalScratchIds,phase,scratchRanking } from './scratch-audit.mjs';
const a={id:'score:balut:0',type:'SCORE_NOW',score:0,lower:2n};
const b={id:'score:fives:0',type:'SCORE_NOW',score:0,lower:1n};
const score={id:'score:choice:15',type:'SCORE_NOW',score:15,lower:3n};
assert.deepEqual(scratchRanking([score,a,b],b.id),{winner:a,alternate:a,strict:true});
assert.deepEqual(scratchRanking([score,a,b],a.id),{winner:a,alternate:b,strict:false});
const lookup={[a.id]:4n,[b.id]:2n,[score.id]:8n};
assert.deepEqual(exactScratchGrades(lookup,4n,[a.id,b.id],b.id,a.id),
  {baselineIsBestScratch:false,candidateIsBestScratch:true,candidateIsGlobal:false,bestScratchIsGlobal:false,exactGain:0.5,scratchRegret:0.5});
assert.equal(phase(20),'early');assert.equal(phase(19),'middle');assert.equal(phase(10),'10');
const card=Object.fromEntries(CATEGORIES.map(c=>[c,[null,null,null,null]]));
const legal=legalScratchIds({scorecard:card,currentDice:[1,1,1,2,2]});
assert(legal.includes(a.id)&&legal.includes(b.id)&&!legal.includes(score.id));
assert(!legalScratchIds({scorecard:{...card,balut:[0,0,0,0]},currentDice:[1,1,1,2,2]}).includes(a.id));
if(process.argv.includes('--frozen')){
  const {rows}=JSON.parse(readFileSync(new URL('./scratch-audit-results.json',import.meta.url)));
  assert.equal(rows.length,28);
  assert.equal(new Set(rows.map(x=>x.group+':'+x.seed)).size,rows.length);
  for(const [group,n] of Object.entries({early:8,middle:8,'8':4,'9':4,'10':4})){
    assert.equal(rows.filter(x=>x.group===group).length,n);
  }
  for(const r of rows){
    assert.deepEqual(r.legal,legalScratchIds(r.position));
    assert.equal(r.position.rollsRemaining,0);
    assert(r.legal.includes(r.baseline)&&r.legal.includes(r.winner)&&r.legal.includes(r.alternate));
    assert.notEqual(r.alternate,r.baseline);
    if(r.replay)assert.equal(r.replay.n,r.replay.wins+r.replay.ties+r.replay.losses);
    if(r.exact)assert(r.exact.exactGain<=r.exact.scratchRegret);
  }
}
console.log('PASS: scratch-only legal actions, within-family versus global optimum, and frozen root accounting');
