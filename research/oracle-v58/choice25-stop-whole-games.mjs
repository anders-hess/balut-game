import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { makeDeepSolver } from './deep-paired-benchmark.mjs';
import { choice25, eligibleChoice25 } from './choice25-stop-eligibility.mjs';
import { fairRollStream, play, summarize } from './paired-benchmark.mjs';
import { actionId, suffixScore } from './rollout-screen.mjs';

const load=name=>JSON.parse(readFileSync(name));
const file=name=>load(new URL('./'+name+'-results.json',import.meta.url));
const prior=file('choice25-stop-transfer').design;
const design={seed:272000000,games:16384,block:2048,tail:7,cap:100000,timeoutMs:12000};
assert(prior.seed+prior.games<=design.seed && prior.continuationSeed+prior.games*prior.stride<=design.seed);
assert.equal(design.games%design.block,0);
const { guide } = cachedV1Guide();
function scout(stream) {
  const opening={turnsRemaining:28,rollsRemaining:2,currentDice:stream[0][0],
    scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]))};
  const triggers=[];
  suffixScore(opening,guide(opening),stream,guide,(p,a)=>{
    if(eligibleChoice25(p,a))triggers.push({turns:p.turnsRemaining,dice:p.currentDice,id:actionId(a)});
  });
  return triggers;
}
function game(seed, stream, triggers, solve) {
  const base=play(stream,'v1'), deep=new Map(), short=new Map();
  const exact=(m,p)=>{
    const key=JSON.stringify([p.scorecard,p.currentDice,p.rollsRemaining]);
    if(!m.has(key)){
      const answer=solve(p);
      assert.equal(answer.status,'EXACT');
      m.set(key,answer);
    }
    return m.get(key);
  };
  const shared=p=>exact(deep,p);
  const flags={shortExactSolver:p=>exact(short,p)};
  const control=play(stream,'exact-tail',base.trace,design.tail,shared,undefined,undefined,flags);
  assert.deepEqual(control.trace.slice(0,21),base.trace.slice(0,21));
  let stopped=false;
  const changed=play(stream,'exact-tail',base.trace,design.tail,shared,undefined,(p,a)=>{
    if(stopped)return null;
    assert(eligibleChoice25(p,a));
    assert.deepEqual({turns:p.turnsRemaining,dice:p.currentDice,id:actionId(a)},triggers[0]);
    stopped=true;
    return choice25;
  },{...flags,choiceStop:true});
  assert(stopped);
  const t=28-triggers[0].turns;
  assert.deepEqual(changed.trace.slice(0,t),control.trace.slice(0,t));
  assert.deepEqual(changed.trace[t].slice(0,1),control.trace[t].slice(0,1));
  assert.equal(changed.trace[t][1].id,'score:choice:25');
  assert.equal(changed.trace[t].length,2);
  assert.equal(control.trace[t][1].id,triggers[0].id);
  assert(control.trace[t].length>2);
  return {seed,triggers,control:control.totalBig,changed:changed.totalBig,deep:deep.size,short:short.size};
}
function scan(offset, solver) {
  const rows=[];
  for(let seed=design.seed+offset;seed<design.seed+offset+design.block;seed++){
    const stream=fairRollStream(seed), triggers=scout(stream);
    if(triggers.length)rows.push(solver?game(seed,stream,triggers,solver):{seed,triggers});
  }
  return rows;
}
function report(rows){
  const ds=new Map(), byTurn={12:[],13:[],14:[]};
  let repeated=0,deep=0,short=0;
  let previous=design.seed-1;
  for(const r of rows){
    assert(r.seed>previous && r.seed<design.seed+design.games);
    previous=r.seed;
    assert(r.triggers.length>0&&r.triggers.every(x=>[12,13,14].includes(x.turns)&&x.id.startsWith('hold:')));
    assert(Number.isInteger(r.control)&&Number.isInteger(r.changed)&&r.deep>0&&r.short>=4);
    repeated+=r.triggers.length-1;
    deep+=r.deep; short+=r.short;
    const d=r.changed-r.control;
    ds.set(r.seed,d); byTurn[r.triggers[0].turns].push(d);
  }
  const stat=d=>({...summarize(d),n:d.length,signs:[1,0,-1].map(s=>d.filter(x=>Math.sign(x)===s).length)});
  return {games:design.games,triggered:rows.length,repeated,deep,short,perSwitch:stat([...ds.values()]),
    perGame:stat(Array.from({length:design.games},(_,i)=>ds.get(design.seed+i)??0)),
    byTurn:Object.fromEntries(Object.entries(byTurn).map(([k,v])=>[k,v.length?stat(v):null]))};
}
const [mode,...rest]=process.argv.slice(2);
if(mode==='--offsets')console.log(Array.from({length:design.games/design.block},(_,i)=>i*design.block).join(' '));
else if(mode==='--merge'){
  const rows=rest.flatMap(load);
  console.log('{"design":'+JSON.stringify(design)+',"rows":[\n'+rows.map(row=>JSON.stringify(row)).join(',\n')+
    '\n],"summary":'+JSON.stringify(report(rows),null,2)+'}');
} else if(mode==='--frozen'){
  const r=file('choice25-stop-whole-games');
  assert.deepEqual(r.design,design); assert.deepEqual(r.summary,report(r.rows));
  console.log('PASS: matched full-game differences, legal first-trigger stop, and silent non-trigger pairing');
} else if(mode==='--rescan'){
  const r=file('choice25-stop-whole-games');
  const offsets=Array.from({length:design.games/design.block},(_,i)=>i*design.block);
  assert.deepEqual(offsets.flatMap(o=>scan(o)),r.rows.map(({seed,triggers})=>({seed,triggers})));
  console.log('PASS: independent rescan of switch incidence');
} else {
  assert.equal(rest.length,1);
  console.log(JSON.stringify(scan(Number(rest[0]),makeDeepSolver(mode,design.cap,design.timeoutMs))));
}
