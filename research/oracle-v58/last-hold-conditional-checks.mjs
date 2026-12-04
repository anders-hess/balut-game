import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { conditionalSummary,reconstruct } from './last-hold-conditional.mjs';
import { actionId } from './rollout-screen.mjs';
const a={seed:1,switched:true,exact:{gainNumerator:'2',denominator:'6'}};
const b={seed:2,switched:true,exact:{gainNumerator:'-1',denominator:'6'}};
const c={seed:3,switched:false};
const x=conditionalSummary([a,b,c]);
assert.equal(x.pairedConditional.numerator,'1');
assert.equal(x.pairedConditional.denominator,'18');
assert.equal(x.pairedConditional.mean,1/18);
assert.deepEqual([x.gains,x.ties,x.losses],[1,0,1]);
assert.equal(conditionalSummary([a,{seed:4,switched:true}]).pairedConditional,null);
assert.deepEqual(conditionalSummary([c]).pairedConditional,{mean:0,min:0,max:0,approx95:null,numerator:'0',denominator:'1'});
assert.throws(()=>conditionalSummary([a,a]));
const witness=reconstruct(680010);
assert.equal(actionId(witness.baseline),'hold:000002');
assert.equal(witness.position.rollsRemaining,1);
assert.equal(Object.values(witness.position.scorecard).flat().filter(x=>x===null).length,8);

if(process.argv.includes('--frozen')){
  const load=f=>JSON.parse(readFileSync(new URL(f,import.meta.url)));
  const {rows,summary,design}=load('./last-hold-conditional-results.json');
  const archive=load('./last-hold-paired-results.json');
  assert.deepEqual(design,archive.design);
  assert.deepEqual(summary,conditionalSummary(rows));
  assert.deepEqual(rows.map(x=>x.seed),archive.pairs.map(x=>x.seed));
  for (const [i,r] of rows.entries()){
    const p=archive.pairs[i];
    const g=p.diagnostic.tests.find(x=>x.switched);
    assert.equal(r.switched,!!g);
    assert.equal(r.realized,p.scores.gate-p.scores.tail7);
    if(!g){ assert(!r.exact); continue; }
    if(!r.exact){
      assert(['STATE_LIMIT','TIMEOUT'].includes(r.status));
      continue;
    }
    assert.equal(r.status,'SOLVED_INTEGER');
    assert.equal(r.baseline,g.baseline);
    assert.equal(r.nominee,g.nominee);
    const e=r.exact,a=r.baselineOutcomes,b=r.nomineeOutcomes;
    assert.equal(e.v1ScoringGainBP,Number(BigInt(e.gainNumerator))/Number(BigInt(e.denominator)));
    assert(Math.abs(e.v1ScoringGainBP-e.optimalGainBP-a.scoringCostBP+b.scoringCostBP)<1e-14);
  }
}
console.log('PASS: V1 seed reconstruction, unconditional exact mean, capped-root accounting and replay parity');
