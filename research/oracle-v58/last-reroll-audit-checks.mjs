import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DESIGN,exactContrast } from './last-reroll-audit.mjs';
const a='hold:020002', b='hold:010002', s='score:choice:13', z='score:balut:0';
const options={[a]:5n,[b]:8n,[s]:10n,[z]:2n};
assert.deepEqual(exactContrast(options,a,{hold:b,score:z}),{
  baselineFamily:'hold',bestFamily:'score',bestHold:[b],bestScore:[s],
  familyMargin:-2n,baselineRegret:5n,withinFamilyRegret:3n,otherFamilyBestDelta:5n,
  nomineeHoldDelta:3n,nomineeScoreDelta:-3n,
});
const reverse=exactContrast({...options,[b]:12n},s,{hold:a,score:s});
assert.equal(reverse.bestFamily,'hold');
assert.equal(reverse.otherFamilyBestDelta,2n);
assert.equal(reverse.nomineeHoldDelta,-5n);
const tie=exactContrast({...options,[b]:10n},s,{hold:b,score:s});
assert.equal(tie.bestFamily,'tie');
assert.equal(tie.baselineRegret,0n);
assert.throws(()=>exactContrast({[a]:1n},a,{hold:a,score:s}));
assert.throws(()=>exactContrast(options,a,{hold:s,score:z}));

if(process.argv.includes('--frozen')){
  const {design,rows}=JSON.parse(readFileSync(new URL('./last-reroll-audit-results.json',import.meta.url)));
  assert.deepEqual(design,DESIGN);
  assert.equal(rows.length,24);
  for(const n of DESIGN.turns) for(const f of ['hold','score'])
    assert.equal(rows.filter(r=>r.position.turnsRemaining===n&&r.family===f).length,DESIGN.quota);
  assert.equal(new Set(rows.map(r=>r.seed+':'+r.position.turnsRemaining)).size,rows.length);
  for(const r of rows){
    assert(r.seed>=DESIGN.seedStart&&r.seed<DESIGN.seedStop);
    assert.equal(r.position.rollsRemaining,1);
    assert(r.baseline.startsWith(r.family+':'));
    assert(r.nominees.hold.startsWith('hold:')&&r.nominees.score.startsWith('score:'));
    if(!r.exact){
      assert(['STATE_LIMIT','TIMEOUT'].includes(r.status));
      continue;
    }
    const e=r.exact;
    assert.equal(r.status,'SOLVED_INTEGER');
    assert.equal(e.baselineFamily,r.family);
    assert.equal(e.bestFamily,e.familyMarginBP>0?'hold':e.familyMarginBP<0?'score':'tie');
    assert.equal(e.baselineRegretBP,Math.max(e.withinFamilyRegretBP,e.otherFamilyBestDeltaBP));
    assert(e.baselineRegretBP>=Math.max(e.nomineeHoldDeltaBP,e.nomineeScoreDeltaBP));
  }
}
console.log('PASS: last-reroll action families, candidate-versus-optimum gaps, ties and frozen sample');
