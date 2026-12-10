import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { isMainThread,parentPort,Worker,workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { evaluate } from './action-bellman.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { nativeProbe } from './native-tail-probe.mjs';
import { fairRollStream } from './paired-benchmark.mjs';
import { suffixBoundary } from './rollout-screen.mjs';

const design={
  turns:[8,9,10],seed:527100000,warmSeed:527200000,coldBoards:12,groups:3,warmPaths:6,
  perBoard:100000,hardCap:500000,probeCap:500000,timeoutMs:180000,
  ordering:'Independent board rows or neighboring continuation boards grouped by origin, with alternating cold/shared order.'
};
const same=['denominator','numerators','beforeRollDenominator','beforeRollNumerator'];
const blank=()=>Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
function opening(stream){
  return {turnsRemaining:28,rollsRemaining:2,scorecard:blank(),currentDice:stream[0][0]};
}
function cards(turns,kind){
  const offset=1000*(turns-8),{guide}=cachedV1Guide();
  if(kind==='independent'){
    return Array.from({length:design.coldBoards},(_,i)=>{
      const stream=fairRollStream(design.seed+offset+i),p=opening(stream);
      return suffixBoundary(p,guide(p),stream,turns,guide);
    });
  }
  const out=[];
  for(let i=0;i<design.groups;i++){
    const seed=design.warmSeed+offset+100*i,stream=fairRollStream(seed),p=opening(stream);
    const card=suffixBoundary(p,guide(p),stream,turns+2,guide);
    const root={turnsRemaining:turns+2,rollsRemaining:2,currentDice:stream[26-turns][0],scorecard:card};
    const alternatives=evaluate({...root,lookahead:1}).actions.filter(x=>x.type==='SCORE_NOW').slice(0,2);
    assert.equal(alternatives.length,2);
    const unique=new Map();
    for(let j=0;j<design.warmPaths;j++)for(const a of alternatives){
      const c=suffixBoundary(root,a,fairRollStream(seed+1+j),turns,guide);
      unique.set(JSON.stringify(c),c);
    }
    out.push(...unique.values());
  }
  return out;
}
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
    timeout:design.timeoutMs,maxBuffer:8*1024*1024});
  const elapsedMs=performance.now()-start;
  assert.ifError(r.error);
  assert.equal(r.status,0,r.stderr);
  const rows=r.stdout.trimEnd().split('\n').map(s=>JSON.parse(s));
  assert.equal(rows.length,lines.length);
  return {elapsedMs,rows};
}
function measure(r,indices){
  const solved=r.rows.filter(x=>x.exact);
  return {elapsedMs:r.elapsedMs,solved:solved.length,capped:r.rows.length-solved.length,
    solvedMemoStates:solved.reduce((s,x)=>s+x.exact.states-x.memoBefore,0),
    commonNewStates:indices.reduce((s,i)=>s+r.rows[i].exact.states-r.rows[i].memoBefore,0),
    peakMemoStates:Math.max(0,...solved.map(x=>x.exact.states)),clears:solved.filter(x=>x.cleared).length};
}
function audit(binary,single,t,kind,i){
  const c=cards(t,kind),lines=c.map(x=>input(x));
  const order=i%2?['shared','cold']:['cold','shared'];
  const r=Object.fromEntries(order.map(m=>[m,batch(binary,m,lines)]));
  const common=[],extra=[];
  let comparisons=0,probes=0,recoveryChecks=0;
  for(const [j,cold] of r.cold.rows.entries()){
    const s=r.shared.rows[j];
    for(const x of [cold,s]){
      if(!x.exact)assert.deepEqual(x,{status:'STATE_LIMIT'});
      else {
        assert.equal(x.exact.status,'EXACT_INTEGER');
        assert.equal(x.exact.remaining,t);
        assert(x.exact.states<=design.hardCap&&x.exact.states-x.memoBefore<=design.perBoard);
      }
    }
    if(!cold.exact){if(s.exact)extra.push(j);continue;}
    assert(s.exact,'shared should not lose a cold result');
    for(const k of same)assert.deepEqual(cold.exact[k],s.exact[k]);
    assert(s.exact.states-s.memoBefore<=cold.exact.states);
    assert.equal(cold.memoBefore,0);
    common.push(j);
    comparisons+=Object.keys(cold.exact.numerators).length;
  }
  for(const j of new Set([...common.slice(0,1),...common.slice(-1),...extra])){
    const direct=nativeProbe(single,{scorecard:c[j],currentDice:[1,2,3,4,5],
      rollsRemaining:2,turnsRemaining:t},design.probeCap,25000,{beforeRoll:true,maxTurns:10});
    assert.equal(direct.status,'SOLVED_INTEGER');
    const exact=r.shared.rows[j].exact;
    assert.equal(direct.denominator,BigInt(exact.denominator));
    assert.equal(direct.turnStart.numerator,BigInt(exact.beforeRollNumerator));
    assert.equal(direct.turnStart.denominator,BigInt(exact.beforeRollDenominator));
    const renamed=Object.fromEntries(Object.entries(exact.numerators).map(([id,q])=>
      [id.replace(/^score:([0-6]):/,(_,c)=>'score:'+CATEGORIES[Number(c)]+':'),BigInt(q)]));
    assert.deepEqual(direct.actions,renamed);
    probes++;
  }
  if(common.length){
    const j=common.find(j=>r.cold.rows[j].exact.states>1);
    const recovery=batch(binary,'shared',[input(c[j],1),lines[j]]).rows;
    assert.deepEqual(recovery[0],{status:'STATE_LIMIT'});
    assert.equal(recovery[1].memoBefore,0);
    assert.equal(recovery[1].exact.beforeRollNumerator,r.cold.rows[j].exact.beforeRollNumerator);
    recoveryChecks++;
  }
  return {t,kind,boards:c.length,order,comparisons,probes,recoveryChecks,sharedOnly:extra.length,
    cold:measure(r.cold,common),shared:measure(r.shared,common)};
}
function stats(rows){
  const sum=f=>rows.reduce((s,x)=>s+f(x),0);
  return {boards:sum(x=>x.boards),pairedActionValues:sum(x=>x.comparisons),
    directProbes:sum(x=>x.probes),recoveryChecks:sum(x=>x.recoveryChecks),
    coldSolved:sum(x=>x.cold.solved),sharedSolved:sum(x=>x.shared.solved),
    coldCommonStates:sum(x=>x.cold.commonNewStates),sharedCommonStates:sum(x=>x.shared.commonNewStates),
    coldMs:sum(x=>x.cold.elapsedMs),sharedMs:sum(x=>x.shared.elapsedMs)};
}
if(isMainThread){
  const [binary,single]=process.argv.slice(2);
  if(binary==='--frozen'){
    const a=JSON.parse(readFileSync(new URL('./deep-boundary-batch-results.json',import.meta.url)));
    assert.deepEqual(a.design,design);assert.deepEqual(a.summary,stats(a.rows));
    assert(a.rows.every(r=>cards(r.t,r.kind).length===r.boards&&r.shared.solved>=r.cold.solved));
    console.log('PASS: frozen configuration, board generation and summary');
  }else{
    assert(binary&&single);
    const cases=design.turns.flatMap(t=>['independent','nearby'].map(kind=>({t,kind})));
    const rows=await Promise.all(cases.map(({t,kind},i)=>new Promise((resolve,reject)=>{
      const w=new Worker(new URL(import.meta.url),{workerData:{binary,single,t,kind,i}});
      w.once('message',resolve);w.once('error',reject);w.once('exit',c=>{if(c)reject(Error('worker '+c));});
    })));
    console.log(JSON.stringify({design,summary:stats(rows),rows},null,2));
  }
}else{
  const {binary,single,t,kind,i}=workerData;
  const r=audit(binary,single,t,kind,i);console.error('completed',t,kind,r.cold.solved,r.shared.solved);
  parentPort.postMessage(r);
}
