import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recommend} from '../../src/logic/oracle/index.js';
import {extendedBoundaryBatchValues} from './boundary-batch-values.mjs';
import {reachFirstRoll} from './eight-turn-expectation.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {applyReroll,fairRollStream,summarize} from './paired-benchmark.mjs';
import {actionId,suffixBoundary} from './rollout-screen.mjs';

const cfg={turns:16,tail:7,n:64,root:4259341000,base:2793400000,stride:128};
const [mode,file,...args]=process.argv.slice(2);
const load=p=>readFileSync(p,'utf8').trim().split('\n').map(JSON.parse);
const original=load(file);
assert.equal(original.length,64);
const prompts=original.filter(r=>r.accepted?.some(Boolean));
if(mode==='measure'){
  const [binary,from,to]=args;
  const {guide}=cachedV1Guide();
  for(const [j,row] of prompts.entries()){
    if(j<Number(from)||j>=Number(to))continue;
    let position=reachFirstRoll(row.seed,guide,cfg.turns,true);
    const replay=fairRollStream(row.seed)[28-cfg.turns];
    while(position.rollsRemaining>row.rolls){
      const a=guide(position);assert.equal(a.type,'REROLL');
      position={...position,currentDice:applyReroll(position.currentDice,a.held,replay[3-position.rollsRemaining]),
        rollsRemaining:position.rollsRemaining-1};
    }
    const actions=recommend(position).actions,baseline=actions[0],alternative=actions.find(a=>actionId(a)===row.b);
    assert.equal(actionId(baseline),row.v1); assert(alternative);
    const cards=[];
    const first=cfg.base+(row.seed-cfg.root)*cfg.stride;
    for(let i=0;i<cfg.n;i++){
      const dice=fairRollStream(first+i);
      cards.push(suffixBoundary(position,baseline,dice,cfg.tail,guide),suffixBoundary(position,alternative,dice,cfg.tail,guide));
    }
    const cap=250000;
    const warm=extendedBoundaryBatchValues(binary,cards,cfg.tail,{cap});
    const cold=extendedBoundaryBatchValues(binary,cards.slice(0,8),cfg.tail,{cap,mode:'cold'});
    assert.deepEqual(warm.numerators.slice(0,8),cold.numerators);
    assert.equal(warm.denominator,cold.denominator);
    const n=Array.from({length:cfg.n},(_,i)=>String(warm.numerators[2*i+1]-warm.numerators[2*i]));
    console.log(JSON.stringify({seed:row.seed,first,checked:8,n}));
  }
}else{
  assert.equal(mode,'report');
  const results=load(args[0]);assert.deepEqual(results.map(r=>r.seed),prompts.map(r=>r.seed));
  const d=7776n**21n;
  const deltas=new Map(results.map(r=>{
    assert.equal(r.n.length,cfg.n);assert.equal(r.first,cfg.base+(r.seed-cfg.root)*cfg.stride);
    return [r.seed,Number(r.n.reduce((s,n)=>s+BigInt(n),0n))/Number(d*BigInt(cfg.n))];
  }));
  const arms=[0,1].map(k=>original.map(r=>r.accepted?.[k]?deltas.get(r.seed):0));
  const signs=xs=>[1,-1,0].map(s=>xs.filter(x=>Math.sign(x)===s).length);
  console.log(JSON.stringify({cfg,roots:prompts.length,potentialExactEndpoints:2*cfg.n*prompts.length,
    cold:results.reduce((a,r)=>a+r.checked,0),baselines:arms.map(a=>({gain:summarize(a),signs:signs(a)})),
    difference:summarize(arms[0].map((x,i)=>arms[1][i]-x))},null,2));
}
