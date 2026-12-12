import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateScore} from '../../src/logic/scoring.js';
import {recommend} from '../../src/logic/oracle/index.js';
import {extendedBoundaryBatchValues} from './boundary-batch-values.mjs';
import {reachFirstRoll} from './eight-turn-expectation.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {applyReroll,fairRollStream,summarize} from './paired-benchmark.mjs';
import {actionId,suffixBoundary} from './rollout-screen.mjs';

const cfg={roots:2048,rootSeed:4259431000,auditSeed:3194300000,pairs:64,stride:128,tail:7,cap:250000};
const choice={type:'SCORE_NOW',category:'choice',smallPoints:25};
function root(i,guide){
  const seed=cfg.rootSeed+i, turns=15+i%4;
  const innovations=fairRollStream(seed)[28-turns];
  let p=reachFirstRoll(seed,guide,turns,i%32===0);
  let a=guide(p);
  while(a.type==='REROLL'){
    assert(p.rollsRemaining>0);
    p={...p,currentDice:applyReroll(p.currentDice,a.held,innovations[3-p.rollsRemaining]),
      rollsRemaining:p.rollsRemaining-1};
    a=guide(p);
  }
  if(a.type!=='SCORE_NOW'||!p.scorecard.choice.includes(null)||
     calculateScore('choice',p.currentDice)!==25)return null;
  if(!((a.category==='fives'&&a.smallPoints===15)||(a.category==='sixes'&&a.smallPoints===18)))return null;
  const shown=recommend(p).actions;
  assert.equal(actionId(shown[0]),actionId(a));
  assert.equal(shown[0].smallPoints,a.smallPoints);
  if(shown.some(x=>x.type==='SCORE_NOW'&&x.category==='choice'))return null;
  return {p,a,i,seed,turns};
}
const [mode,first,second,third,fourth]=process.argv.slice(2);
const load=p=>readFileSync(p,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
if(mode==='scan'){
  const {guide}=cachedV1Guide();
  for(let i=Number(first);i<Number(second);i++){
    const r=root(i,guide);
    if(r)console.log(JSON.stringify({i,seed:r.seed,turns:r.turns,dice:r.p.currentDice,rolls:r.p.rollsRemaining,v1:r.a.category,points:r.a.smallPoints}));
  }
}else if(mode==='audit'){
  const {guide}=cachedV1Guide(), rows=load(second).slice(Number(third),Number(fourth));
  for(const row of rows){
    const r=root(row.i,guide); assert(r);
    const start=cfg.auditSeed+row.i*cfg.stride,cards=[];
    for(let k=0;k<cfg.pairs;k++){
      const dice=fairRollStream(start+k);
      cards.push(suffixBoundary(r.p,r.a,dice,cfg.tail,guide),suffixBoundary(r.p,choice,dice,cfg.tail,guide));
    }
    const exact=extendedBoundaryBatchValues(first,cards,cfg.tail,{cap:cfg.cap});
    const cold=extendedBoundaryBatchValues(first,cards.slice(0,4),cfg.tail,{cap:cfg.cap,mode:'cold'});
    assert.deepEqual(exact.numerators.slice(0,4),cold.numerators);
    assert.equal(exact.denominator,7776n**21n);
    assert.equal(cold.denominator,exact.denominator);
    const deltas=Array.from({length:cfg.pairs},(_,k)=>exact.numerators[2*k+1]-exact.numerators[2*k]);
    const sum=(xs)=>String(xs.reduce((x,y)=>x+y,0n));
    console.log(JSON.stringify({...row,start,endpoints:cards.length,cold:4,n:sum(deltas),
      panel1:sum(deltas.slice(0,cfg.pairs/2)),panel2:sum(deltas.slice(cfg.pairs/2))}));
  }
}else{
  assert.equal(mode,'report');
  const scan=load(first), audit=load(second);
  assert.deepEqual(audit.map(r=>r.i),scan.map(r=>r.i));
  assert.equal(scan.length,new Set(scan.map(r=>r.i)).size);
  assert(scan.every((r,j)=>r.i>=0&&r.i<cfg.roots&&(j===0||scan[j-1].i<r.i)&&r.seed===cfg.rootSeed+r.i));
  for(const [j,r] of audit.entries()){
    for(const key of ['i','seed','turns','dice','rolls','v1','points'])assert.deepEqual(r[key],scan[j][key]);
    assert.equal(r.start,cfg.auditSeed+r.i*cfg.stride);
    assert.equal(r.endpoints,2*cfg.pairs);
    assert.equal(r.cold,4);
    assert.equal(BigInt(r.n),BigInt(r.panel1)+BigInt(r.panel2));
  }
  const read=(n,pairs=cfg.pairs)=>Number(BigInt(n))/Number(BigInt(pairs)*7776n**21n);
  const rows=audit.map(r=>({...r,estimate:read(r.n),first:read(r.panel1,cfg.pairs/2),second:read(r.panel2,cfg.pairs/2)}));
  const byIndex=new Map(rows.map(r=>[r.i,r.estimate]));
  console.log(JSON.stringify({cfg,triggers:rows.length,endpoints:rows.length*cfg.pairs*2,cold:rows.length*4,
    better:rows.filter(r=>r.estimate>0).length,worse:rows.filter(r=>r.estimate<0).length,
    bothPositive:rows.filter(r=>r.first>0&&r.second>0).length,
    triggered:rows.length?summarize(rows.map(r=>r.estimate)):null,
    perStart:summarize(Array.from({length:cfg.roots},(_,i)=>byIndex.get(i)??0)),rows},null,2));
}
