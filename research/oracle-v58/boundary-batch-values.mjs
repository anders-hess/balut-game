import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';

// A resource failure is not an estimate. Callers must explicitly choose a
// common shallower horizon if they want a comparable all-action report.
export class ExactBoundaryLimit extends Error {
  constructor(reason,count,total){
    super('Exact boundary resource limit: '+reason);
    this.reason=reason;
    this.count=count;
    this.total=total;
  }
}

// Turn-start values only, with every query kept on the same horizon.
export function boundaryBatchValues(binary,cards,tail,opts={}){
  assert([2,3,4,5,6,7].includes(tail));
  return query(binary,cards,tail,{...opts,deep:false});
}

export function extendedBoundaryBatchValues(binary,cards,tail,opts={}){
  assert([7,8,9].includes(tail));
  return query(binary,cards,tail,{...opts,deep:true});
}

// Separate opt-in adapter for the eleven-turn cold successor check.
export function elevenTurnSuccessorBatchValues(binary,cards,opts={}){
  return query(binary,cards,10,{...opts,mode:'cold',deep:true});
}

// Compare two scored successors without enumerating the original turn.
export function tenTurnScorePairValues(binary,cards,opts={}){
  assert.equal(cards.length,2);
  return query(binary,cards,10,{...opts,deep:true});
}

function query(binary, cards, tail, {mode='shared',cap=100000,deep=false,timeout=120000}={}){
  assert(['shared','cold'].includes(mode));
  assert(Number.isSafeInteger(cap)&&cap>=1&&cap<=(deep?250000:100000));
  assert(Number.isSafeInteger(timeout)&&timeout>0&&timeout<=180000);
  assert(cards.length>0&&cards.length<=4096);
  const input=cards.map(card=>{
    const {categoryTotals,totalSmall}=calcTotals(card);
    const slots=CATEGORIES.map(c=>card[c].filter(x=>x===null).length);
    assert.equal(slots.reduce((a,b)=>a+b,0),tail);
    return [...slots,...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
      ...['straight','fullHouse','balut'].map(c=>card[c].filter(x=>x>0).length),
      totalSmall,cap].join(' ');
  }).join('\n')+'\n';
  const r=spawnSync(binary,[mode],{input,encoding:'utf8',timeout,maxBuffer:24*1024*1024});
  if(deep&&r.error?.code==='ETIMEDOUT')throw new ExactBoundaryLimit('TIME_LIMIT',null,cards.length);
  assert.ifError(r.error);
  assert.equal(r.status,0,r.stderr);
  const rows=r.stdout.trimEnd().split('\n').map(s=>JSON.parse(s));
  assert.equal(rows.length,cards.length);
  if(deep) {
    const capped=rows.filter(x=>x.status==='STATE_LIMIT');
    if(capped.length){
      assert(rows.every(x=>x.status==='STATE_LIMIT'||x.exact?.status==='EXACT_INTEGER'));
      throw new ExactBoundaryLimit('STATE_LIMIT',capped.length,cards.length);
    }
  }
  const denominator=7776n**BigInt(3*tail);
  const numerators=rows.map(({exact})=>{
    assert.equal(exact?.status,'EXACT_INTEGER','no estimated fallback for turn-start value');
    assert.equal(exact.remaining,tail);
    assert.equal(BigInt(exact.beforeRollDenominator),denominator);
    assert.match(exact.beforeRollNumerator,/^-?\d+$/);
    return BigInt(exact.beforeRollNumerator);
  });
  return {denominator,numerators};
}
