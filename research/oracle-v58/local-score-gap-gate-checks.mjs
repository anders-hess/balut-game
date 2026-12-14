import assert from 'node:assert/strict';
import {rankScoreGaps,lowerBound} from './local-score-gap-gate.mjs';
for(const n of [8,16,32]){
  const base=Array(n).fill(0);
  const good=base.map((_,i)=>i%2?.24:.28);
  const close=base.map((_,i)=>i%2?-.25:.28);
  assert.equal(rankScoreGaps([base,good,close],0,n).pick,1);
  assert.equal(rankScoreGaps([base,close],0,n).pick,0);
  assert.equal(rankScoreGaps([base,close],0,n).naive,1);
  assert.equal(lowerBound([.9,...Array(n-1).fill(.9)],n),null);
}
console.log('Verified gate, abstention, and zero-variance handling at all three path budgets.');
