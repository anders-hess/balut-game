import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';

// Turn-start values only, with every query kept on the same horizon.
export function boundaryBatchValues(binary, cards, tail, {mode='shared',cap=100000}={}){
  assert([4,7].includes(tail)&&['shared','cold'].includes(mode));
  assert(Number.isSafeInteger(cap)&&cap>=1&&cap<=100000);
  assert(cards.length>0&&cards.length<=4096);
  const input=cards.map(card=>{
    const {categoryTotals,totalSmall}=calcTotals(card);
    const slots=CATEGORIES.map(c=>card[c].filter(x=>x===null).length);
    assert.equal(slots.reduce((a,b)=>a+b,0),tail);
    return [...slots,...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
      ...['straight','fullHouse','balut'].map(c=>card[c].filter(x=>x>0).length),
      totalSmall,cap].join(' ');
  }).join('\n')+'\n';
  const r=spawnSync(binary,[mode],{input,encoding:'utf8',timeout:120000,maxBuffer:24*1024*1024});
  assert.ifError(r.error);
  assert.equal(r.status,0,r.stderr);
  const rows=r.stdout.trimEnd().split('\n').map(s=>JSON.parse(s));
  assert.equal(rows.length,cards.length);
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
