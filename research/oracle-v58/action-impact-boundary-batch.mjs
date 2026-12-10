import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { evaluate } from './action-bellman.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { suffixBoundary } from './rollout-screen.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const design={tailTurns:[4,7],paths:16,perBoard:100000,hardCap:200000,processTimeoutMs:120000,
  fixture:'Eight frozen depth-tradeoff positions and the same paths/boards as boundary profile',
  timing:'One worker per fixture; same input ordering and native binary, rotate cold/shared order; measured as two separate batch processes, not the old per-board process'};
function input(card,cap=design.perBoard){
  const {categoryTotals,totalSmall}=calcTotals(card);
  return [...CATEGORIES.map(c=>card[c].filter(x=>x===null).length),
    ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
    ...['straight','fullHouse','balut'].map(c=>card[c].filter(x=>x>0).length),
    totalSmall,cap].join(' ');
}
function batch(binary,mode,lines){
  const start=performance.now();
  const r=spawnSync(binary,[mode],{input:lines.join('\n')+'\n',encoding:'utf8',
    timeout:design.processTimeoutMs,maxBuffer:8*1024*1024});
  const elapsedMs=performance.now()-start;
  assert.ifError(r.error);
  assert.equal(r.status,0,r.stderr);
  const rows=r.stdout.trimEnd().split('\n').map(s=>JSON.parse(s));
  assert.equal(rows.length,lines.length);
  return {elapsedMs,rows};
}
function summaryRun(r){
  return {elapsedMs:r.elapsedMs,nativeMs:r.rows.reduce((s,x)=>s+1000*x.exact.seconds,0),
    newMemoStates:r.rows.reduce((s,x)=>s+x.exact.states-x.memoBefore,0),
    maxMemoStates:Math.max(...r.rows.map(x=>x.exact.states)),clears:r.rows.filter(x=>x.cleared).length};
}
function audit(binary,single,position,fixture,i){
  const {seed,rolloutSeed}=fixture;
  const {guide}=cachedV1Guide();
  const arms=evaluate({...position,lookahead:1}).actions;
  const order=i%2?[...design.tailTurns].reverse():design.tailTurns;
  const modes=order.map(tail=>{
    const boards=new Map();
    for(let path=0;path<design.paths;path++){
      const stream=fairRollStream(rolloutSeed+path);
      for(const a of arms){
        const c=suffixBoundary(position,a,stream,tail,guide);
        boards.set(JSON.stringify(c),c);
      }
    }
    const cards=[...boards.values()];
    const lines=cards.map(c=>input(c));
    const op=i%2?['shared','cold']:['cold','shared'];
    const r=Object.fromEntries(op.map(m=>[m,batch(binary,m,lines)]));
    for(const [j,{exact:c,memoBefore:before}] of r.cold.rows.entries()){
      const {exact:s,memoBefore}=r.shared.rows[j];
      assert.equal(c.status,'EXACT_INTEGER');
      assert.equal(s.status,c.status);
      for(const key of ['remaining','denominator','numerators','beforeRollDenominator','beforeRollNumerator'])
        assert.deepEqual(s[key],c[key]);
      assert(c.states>=0&&s.states<=design.hardCap);
      assert.equal(before,0);
      assert(s.states-memoBefore<=c.states);
    }
    let independentlyProbed=0;
    for(const j of [0,cards.length-1]){
      const direct=nativeProbe(single,{scorecard:cards[j],currentDice:[1,2,3,4,5],
        rollsRemaining:2,turnsRemaining:tail},design.perBoard,12000,{beforeRoll:true});
      assert.equal(direct.status,'SOLVED_INTEGER');
      const x=r.cold.rows[j].exact;
      assert.equal(direct.turnStart.numerator,BigInt(x.beforeRollNumerator));
      assert.equal(direct.turnStart.denominator,BigInt(x.beforeRollDenominator));
      independentlyProbed++;
    }
    // A hard miss must fail closed, clear partially filled memo, and allow a
    // valid next request to reproduce the exact cold result.
    const j=r.cold.rows.findIndex(x=>x.exact.states>1);
    assert(j>=0);
    const recovery=batch(binary,'shared',[input(cards[j],1),lines[j]]).rows;
    assert.deepEqual(recovery[0],{status:'STATE_LIMIT'});
    assert.equal(recovery[1].memoBefore,0);
    assert.equal(recovery[1].exact.beforeRollNumerator,r.cold.rows[j].exact.beforeRollNumerator);
    return {tail,cards:cards.length,independentlyProbed,order:op,
      actionValues:r.cold.rows.reduce((s,x)=>s+Object.keys(x.exact.numerators).length,0),
      cold:summaryRun(r.cold),shared:summaryRun(r.shared)};
  });
  return {seed,modes};
}
if(isMainThread){
  const [binary,single]=process.argv.slice(2);
  assert(binary&&single);
  const fixtures=file('action-impact-boundary-profile').rows;
  const depthRows=file('action-impact-tail-tradeoff').fixtures;
  const labels={12:'twelve',13:'thirteen',14:'fourteen'};
  const rows=await Promise.all(fixtures.map((fixture,i)=>new Promise((resolve,reject)=>{
    const turns=depthRows.find(x=>x[0]===fixture.seed)[2];
    const position=file(labels[turns]+'-turn-holdout').rows.find(x=>x.seed===fixture.seed).position;
    const w=new Worker(new URL(import.meta.url),{workerData:{binary,single,fixture,position,i}});
    w.once('message',resolve); w.once('error',reject);
    w.once('exit',code=>{if(code!==0)reject(new Error('worker exit '+code));});
  })));
  const summary=Object.fromEntries(design.tailTurns.map(t=>{
    const m=rows.map(r=>r.modes.find(x=>x.tail===t));
    const profile=file('action-impact-boundary-profile').summary[t];
    const sum=k=>m.reduce((s,x)=>s+x[k],0);
    assert.equal(sum('cards'),profile.rawBoards);
    const mode=k=>Object.fromEntries(['elapsedMs','nativeMs','newMemoStates','clears']
      .map(prop=>[prop,m.reduce((s,x)=>s+x[k][prop],0)]));
    const cold=mode('cold'),shared=mode('shared');
    return [t,{cards:sum('cards'),actionValues:sum('actionValues'),independentlyProbed:sum('independentlyProbed'),
      cold,shared,elapsedSpeedup:cold.elapsedMs/shared.elapsedMs}];
  }));
  console.log(JSON.stringify({design,summary,rows},null,2));
}else{
  const {binary,single,fixture,position,i}=workerData;
  const r=audit(binary,single,position,fixture,i);
  console.error('completed',r.seed);
  parentPort.postMessage(r);
}
