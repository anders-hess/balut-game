import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderDanish } from './action-impact-report.mjs';
import { ExactBoundaryLimit } from './boundary-batch-values.mjs';
import { hybridActionReport,hybridEightOrSevenReport } from './hybrid-action-report.mjs';

const r=JSON.parse(readFileSync(new URL('./twelve-turn-holdout-results.json',import.meta.url))).rows[0];
const lookup=(cards,tail)=>({denominator:7776n**BigInt(3*tail),
  numerators:cards.map((_,i)=>BigInt(i+1)*7776n**BigInt(3*tail))});
const opts={samples:2,seed:528300000,lookup};
const report=hybridEightOrSevenReport(r.position,opts);
assert.equal(report.exactTailTurns,8);
assert.equal(report.boundaryFallback,undefined);
assert.match(renderDanish(report),/sidste 8 ture/);
for(const [reason,failed] of [['STATE_LIMIT',1],['TIME_LIMIT',null]]){
  const paths=[];
  const fallback=hybridEightOrSevenReport(r.position,{...opts,lookup(cards,tail){
    paths.push(tail);
    if(tail===8)throw new ExactBoundaryLimit(reason,failed,cards.length);
    return lookup(cards,tail);
  }});
  assert.deepEqual(paths,[8,7]);
  const {boundaryFallback,...common}=fallback;
  assert.equal(boundaryFallback.reason,reason);
  assert.equal(boundaryFallback.failed,failed);
  assert.deepEqual(common,hybridActionReport(r.position,{...opts,tail:7}));
  assert.match(renderDanish(fallback),/sidste 7 ture.+Otte slutture overskred beregningsloftet/);
}
assert.throws(()=>hybridEightOrSevenReport(r.position,{...opts,lookup(){throw Error('wrong shape');}}),/wrong shape/);
console.log('PASS: exact-eight label, coherent whole-report fallback, and strict failure handling');
