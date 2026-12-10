import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { exactHeldContinuations } from './last-hold-continuation.mjs';
const scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,c==='choice'||c==='sixes'?[0,0,0,null]:[0,0,0,0]]));
const p={currentDice:[2,2,2,2,1],scorecard,rollsRemaining:1,turnsRemaining:2};
const nums=Object.fromEntries([1,2,3,4,5,6].map(d=>['score:choice:'+(8+d),BigInt(d)]));
nums['score:sixes:0']=0n;
nums['score:sixes:6']=10n;
const guide=({currentDice:dice})=>({actions:[{type:'SCORE_NOW',category:'choice',score:dice.reduce((a,b)=>a+b,0)}]});
const out=exactHeldContinuations(p,'hold:040000',nums,guide);
assert.deepEqual(out,{forced:21n*1296n,optimal:25n*1296n,outcomes:6,lowerScoreChoices:1});
assert.throws(()=>exactHeldContinuations(p,'hold:000001',nums,guide));
assert.throws(()=>exactHeldContinuations({...p,rollsRemaining:2},'hold:040000',nums,guide));

if(process.argv.includes('--frozen')){
  const load=f=>JSON.parse(readFileSync(new URL(f,import.meta.url)));
  const prior=load('./last-hold-holdout-results.json').rows.filter(x=>x.gate.wouldSwitch);
  const {rows}=load('./last-hold-continuation-results.json');
  assert.deepEqual(rows.map(x=>x.seed),prior.map(x=>x.seed));
  for (const [i,r] of rows.entries()){
    assert.equal(r.exact.optimalGainBP,prior[i].exact.gateGainBP);
    assert.equal(r.exact.v1ScoringGainBP,Number(BigInt(r.exact.gainNumerator))/Number(BigInt(r.exact.denominator)));
    assert(Math.abs(r.exact.v1ScoringGainBP-r.exact.optimalGainBP-r.baselineOutcomes.scoringCostBP+r.nomineeOutcomes.scoringCostBP)<1e-14);
    for(const [id,summary] of [[r.baseline,r.baselineOutcomes],[r.nominee,r.nomineeOutcomes]]){
      const size=[...id.slice(5)].reduce((a,b)=>a+Number(b),0);
      assert.equal(summary.outcomes,6**(5-size));
      assert(summary.suboptimalScores>=0&&summary.suboptimalScores<=summary.outcomes);
      assert(summary.scoringCostBP>=0);
    }
  }
}
console.log('PASS: last-roll multiplicities, held-dice legality, optimum parity and rational gain');
