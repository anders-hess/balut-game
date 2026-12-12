import assert from 'node:assert/strict';
import test from 'node:test';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {reachFirstRoll} from './eight-turn-expectation.mjs';
import {renderImpactVsV1Danish} from './exact-impact-vs-v1.mjs';
import {beginPreparedImpact,preparePlayerImpact,preparedPlayerImpact} from './prepared-player-impact.mjs';

const {guide}=cachedV1Guide(), binary=process.env.ORACLE_NATIVE_PREP;
const board=(seed=4259311016)=>reachFirstRoll(seed,guide,10);
const assertUnavailable=(r,reason)=>{
  assert.equal(r.method,'unavailable');
  assert.equal(r.reason,reason);
  assert.equal(r.recommendedId,r.v1ActionId);
  assert.deepEqual(r.certifiedBest,[]);
  assert(!('rows' in r));
  assert.doesNotMatch(renderImpactVsV1Danish(r),/Forskel fra v1/);
};

test('a pending or stale job never substitutes numerical advice',()=>{
  const p=board(), other=board(4259311017);
  const job=beginPreparedImpact(p.scorecard,10);
  assertUnavailable(preparedPlayerImpact(p,undefined,15),'PREPARATION_PENDING');
  assertUnavailable(preparedPlayerImpact(p,job,15),'PREPARATION_PENDING');
  assertUnavailable(preparedPlayerImpact({...other,currentDice:p.currentDice},job,15),'STALE_PREPARATION');
});

test('native preparation becomes exact only at completion and covers later dice on same card',
  {skip:!binary},()=>{
    const p=board(), times=[10,20];
    const job=preparePlayerImpact(binary,p.scorecard,{now:()=>times.shift()});
    assert.equal(job.plan.status,'SOLVED_INTEGER');
    assertUnavailable(preparedPlayerImpact(p,job,19.999),'PREPARATION_PENDING');
    const exact=preparedPlayerImpact(p,job,20);
    assert.equal(exact.method,'exact');
    assert.equal(exact.recommendedId,'hold:010010');
    assert.equal(exact.v1ActionId,'hold:000000');
    for(const rollsRemaining of [1,0]){
      const next={...p,rollsRemaining,currentDice:[1,2,3,4,5]};
      const later=preparedPlayerImpact(next,job,21);
      assert.equal(later.method,'exact');
      assert.equal(later.rows[0].finalBP[0].denominator,String(7776n**BigInt(27+rollsRemaining)));
    }
    const pNext={...reachFirstRoll(4259311016,guide,9),currentDice:p.currentDice};
    assertUnavailable(preparedPlayerImpact(pNext,job,21),'STALE_PREPARATION');
  });

test('native resource cap reaches a clear terminal fallback', {skip:!binary},()=>{
  const p=board(),times=[11,12];
  const job=preparePlayerImpact(binary,p.scorecard,{cap:1,now:()=>times.shift()});
  assertUnavailable(preparedPlayerImpact(p,job,11.5),'PREPARATION_PENDING');
  assertUnavailable(preparedPlayerImpact(p,job,12),'STATE_LIMIT');
});
