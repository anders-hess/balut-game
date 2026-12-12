import assert from 'node:assert/strict';
import test from 'node:test';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {evaluate} from './action-bellman.mjs';
import {signedExactDelta} from './action-impact-report.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {reachFirstRoll} from './eight-turn-expectation.mjs';
import {exactImpactVsV1,nativeImpactVsV1,renderImpactVsV1Danish} from './exact-impact-vs-v1.mjs';

const binary=process.env.ORACLE_NATIVE;
const {guide}=cachedV1Guide();
const example=()=>reachFirstRoll(4259251032,guide,9);
const num=r=>BigInt(r.deltaVsV1BP.numerator);

test('both signs and nonzero subcent differences stay visible',()=>{
  const delta=n=>signedExactDelta({numerator:String(n),denominator:'1000'});
  assert.deepEqual([175,0,-175,1,-1,10,-10].map(delta),
    ['+0,18','0,00','−0,18','+<0,01','−<0,01','+0,01','−0,01']);
});

test('near ties remain ordered, and an exact tie preserves v1 as recommendation',()=>{
  const p=example(), legal=evaluate({...p,lookahead:1});
  const v1=exactImpactVsV1(p,()=>({status:'STATE_LIMIT'})).v1ActionId;
  const alternate=legal.actions.find(a=>a.id!==v1).id;
  // Actual physically valid bounds, fake in-bound Q only to isolate rendering and tie logic.
  const denominator=1000n*legal.denominator;
  const baseline=legal.actions.reduce((m,a)=>a.lower>m?a.lower:m,legal.actions[0].lower)*1000n+500n;
  const q=(id,tie)=>id===v1?baseline:id===alternate?baseline+(tie?0n:1n):baseline-1n;
  const result=tie=>exactImpactVsV1(p,()=>({status:'SOLVED_INTEGER',denominator,
    actions:Object.fromEntries(legal.actions.map(a=>[a.id,q(a.id,tie)]))}));
  assert.equal(result(true).recommendedId,v1);
  const out=result(false);
  assert.deepEqual(out.certifiedBest,[alternate]);
  assert.equal(out.recommendedId,alternate);
  assert.equal(out.rows[0].id,alternate);
  assert.equal(num(out.rows.find(r=>r.id===v1)),0n);
  assert.equal(num(out.rows[0]),1n);
  assert.match(renderImpactVsV1Danish(out),/\+<0,01/);
});

test('incomplete or nonexact inputs cannot masquerade as exact',()=>{
  const p=example();
  for(const status of ['SOLVED_FLOAT64','BOUNDED','SOLVED_INTEGER']){
    assert.throws(()=>exactImpactVsV1(p,()=>({status,denominator:1n,actions:{}})));
  }
  for(const status of ['STATE_LIMIT','TIMEOUT','OUTSIDE_EXACT_WINDOW']){
    const report=exactImpactVsV1(p,()=>({status}));
    assert.equal(report.method,'unavailable');
    assert.equal(report.recommendedId,report.v1ActionId);
    assert.deepEqual(report.certifiedBest,[]);
    assert(!('rows' in report));
    assert.match(renderImpactVsV1Danish(report),/Rådet er ikke bevist optimalt/);
  }
});

test('native report at 8, 9 and 10; real cap; independent legal set and signs', {skip:!binary},()=>{
  for(const turns of [8,9,10]){
    const p=reachFirstRoll(4259251032,guide,turns);
    const report=nativeImpactVsV1(binary,p);
    assert.equal(report.method,'exact');
    const legal=evaluate({...p,lookahead:1});
    assert.deepEqual(report.rows.map(r=>r.id).sort(),legal.actions.map(a=>a.id).sort());
    assert(report.rows.some(r=>r.kind==='scratch'));
    const baseline=report.rows.find(r=>r.id===report.v1ActionId);
    assert.equal(num(baseline),0n);
    assert(report.rows.some(r=>num(r)<0n));
    for(const [i,row] of report.rows.entries()){
      assert.equal(row.deltaVsV1BP.denominator,row.finalBP[0].denominator);
      assert.equal(num(row),BigInt(row.finalBP[0].numerator)-BigInt(baseline.finalBP[0].numerator));
      if(i)assert(num(report.rows[i-1])>=num(row));
    }
    assert.deepEqual(JSON.parse(JSON.stringify(report)),report);
    if(turns===9){
      assert.deepEqual(report.rows[0].held,[1,2,4,5]);
      assert.deepEqual(baseline.held,[5]);
      assert.match(renderImpactVsV1Danish(report),/Behold 1, 2, 4, 5 \(optimalt\).*\+0,18/);
      assert.match(renderImpactVsV1Danish(report),/Behold 5 \(v1’s valg\).*\| 0,00 \|/);
    }
  }
  assert.equal(nativeImpactVsV1(binary,example(),{cap:1}).reason,'STATE_LIMIT');
  assert.equal(nativeImpactVsV1(binary,example(),{maxTurns:7}).reason,'OUTSIDE_EXACT_WINDOW');
});

test('one legal action remains optimal even with negative absolute Big Points',()=>{
  const scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,[0,0,0,c==='fours'?null:0]]));
  const position={scorecard,currentDice:[1,1,1,1,1],rollsRemaining:0,turnsRemaining:1};
  const solved=evaluate({...position,lookahead:1});
  const report=exactImpactVsV1(position,()=>({status:'SOLVED_INTEGER',denominator:solved.denominator,
    actions:Object.fromEntries(solved.actions.map(a=>[a.id,a.lower]))}));
  assert.equal(report.rows.length,1);
  assert.equal(report.recommendedId,report.v1ActionId);
  assert.equal(num(report.rows[0]),0n);
  assert.match(renderImpactVsV1Danish(report),/-2,00/);
});
