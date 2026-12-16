import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {optimalThresholdMass,FOCUS_TURN_DENOMINATOR as focusDen} from './action-bellman.mjs';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={controlSeed:934801000,workers:8,tail:7,reps:256};
const den=7776n**21n;
const {guide}=cachedV1Guide(1024);
function next(p){
  const a=guide(p);
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}
const cats=['choice','sixes'];
const room=(card,c)=>card[c].filter(x=>x===null).length;
const scored=(card,c)=>card[c].reduce((s,v)=>s+(v??0),0);
function state(card,c){
  const gap=BIG_POINT_RULES[c].threshold-scored(card,c), slots=room(card,c);
  return {gap,slots,slack:30*slots-gap,attainable:gap<=30*slots,closed:gap<=0};
}
const odds=new Map();
function oneTurn(gap){
  if(!odds.has(gap)){
    const mass=optimalThresholdMass('choice',gap);
    assert(mass>0n&&mass<=focusDen);
    odds.set(gap,mass);
  }
  return odds.get(gap);
}
export function qualifies(p,a,b){
  if(p.turnsRemaining<12||p.turnsRemaining>21||a.type!=='SCORE_NOW'||b.type!=='SCORE_NOW'||
    a.category!=='sixes'||a.smallPoints!==24||b.category!=='choice'||b.smallPoints===25)return false;
  const sum=xs=>xs.reduce((s,v)=>s+(v??0),0),slots=xs=>xs.filter(v=>v===null).length;
  const choice=p.scorecard.choice,sixes=p.scorecard.sixes,c=100-sum(choice),n=78-sum(sixes);
  return slots(choice)===1&&c>=21&&c<=25&&b.smallPoints>=c&& n>24&&n-24<=30*(slots(sixes)-1);
}
function replay(r){
  const stream=fairRollStream(r.seed);
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let turn=0;turn<17;turn++){
    const turnsRemaining=28-turn;let currentDice=stream[turn][0];
    for(let j=0;j<3;j++){
      const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining},a=next(p);
      if(a.type==='SCORE_NOW'){
        const b=guide(p);
        if(qualifies(p,b,a)){
          assert.equal(r.switches.length,1);
          assert.deepEqual({turnsRemaining,choice:a.smallPoints,sixes:b.smallPoints,dice:currentDice,
            choiceRow:scorecard.choice,sixesRow:scorecard.sixes},r.switches[0]);
          const before=cats.map(c=>state(scorecard,c));
          const pairs=[a,b].map(x=>cats.map(c=>state(applyScore(scorecard,currentDice,x),c)));
          const mass=oneTurn(before[0].gap);
          return {p,a,b,seed:r.seed,observed:r.delta,group:r.delta<0?'prior loss':'prior win',
            before,pairs,mass:mass.toString(),oneTurn:Number(mass)/Number(focusDen)};
        }
        scorecard=applyScore(scorecard,currentDice,a);break;
      }
      assert(j<2);currentDice=applyReroll(currentDice,a.held,stream[turn][j+1]);
    }
  }
  assert.fail('Switch did not replay');
}
function scan(){
  const {summary}=JSON.parse(readFileSync(new URL('./local-choice-bank-fullgame.json',import.meta.url)));
  assert.equal(summary.affected.length,33);
  const losses=summary.affected.filter(r=>r.delta<0);
  assert.equal(losses.length,7);
  const roots=[...losses,...summary.affected.slice(-2)].map((r,id)=>({...replay(r),id,reps:cfg.reps}));
  assert.equal(new Set(roots.map(r=>r.seed)).size,roots.length);
  return roots;
}
const key=card=>{
  const {categoryTotals,totalSmall}=calcTotals(card);
  return [...CATEGORIES.map(c=>card[c].filter(v=>v===null).length),
    ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
    ...['straight','fullHouse','balut'].map(c=>card[c].filter(v=>v>0).length),totalSmall].join(',');
};
function bench(bin,roots){
  let endpoints=0,coldCount=0;
  const rows=roots.map(r=>{
    const actions=[r.a,r.b], cards=new Map();
    function intern(card){
      const k=key(card);
      if(!cards.has(k))cards.set(k,{index:cards.size,card});
      return cards.get(k).index;
    }
    const qs=Array.from({length:r.reps},(_,i)=>{
      const stream=fairRollStream(cfg.controlSeed+r.id*1024+i);
      return actions.map(a=>intern(suffixBoundary(r.p,a,stream,cfg.tail,next)));
    });
    const input=[...cards.values()].map(x=>x.card),nums=[];
    for(let i=0;i<input.length;i+=72){
      const batch=input.slice(i,i+72);
      const ex=boundaryBatchValues(bin,batch,cfg.tail,{mode:'shared',cap:100000,timeout:180000});
      const cold=boundaryBatchValues(bin,batch.slice(0,1),cfg.tail,{mode:'cold',cap:100000,timeout:180000});
      assert.equal(ex.denominator,den);assert.equal(ex.numerators[0],cold.numerators[0]);
      endpoints+=batch.length;coldCount++;nums.push(...ex.numerators);
    }
    const difference=summarize(qs.map(([a,b])=>Number(nums[b]-nums[a])/Number(den)));

    return {seed:r.seed,id:r.id,reps:r.reps,observed:r.observed,focusMass:r.mass,oneTurn:r.oneTurn,group:r.group,turnsRemaining:r.p.turnsRemaining,
      scorecard:r.p.scorecard,dice:r.p.currentDice,rollsRemaining:r.p.rollsRemaining,
      scores:actions.map(a=>a.smallPoints),before:r.before,after:r.pairs,difference};
  });
  return {rows,endpoints,coldCount};
}
if(!isMainThread)parentPort.postMessage(bench(...workerData));
else{
  const roots=scan();
  const bin=process.argv[2];assert(bin);
  console.error(JSON.stringify({seeds:roots.map(r=>r.seed)}));
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[bin,roots.filter((r,i)=>i%cfg.workers===w)]});
    worker.once('message',resolve);worker.once('error',reject);worker.once('exit',c=>{if(c)reject(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows).sort((a,b)=>a.id-b.id);
  assert.equal(rows.length,roots.length);
  console.log(JSON.stringify({cfg,focusDen:focusDen.toString(),rows,
    endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.coldCount,0)},null,2));
}
