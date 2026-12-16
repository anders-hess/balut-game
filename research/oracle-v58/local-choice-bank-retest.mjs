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

const cfg={prefixSeed:934501000,controlSeed:934601000,games:6144,workers:8,tail:7,reps:96,targetReps:192,perBand:4};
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
function row(p,a,b,seed){
  const before=cats.map(c=>state(p.scorecard,c));
  const pairs=[a,b].map(x=>cats.map(c=>state(applyScore(p.scorecard,p.currentDice,x),c)));
  if(a.smallPoints===25||b.smallPoints<18||before[0].slots!==1||before[0].closed||!pairs[0][0].closed||
     before[1].closed||pairs[1][1].closed||!pairs[1][1].attainable)return null;
  const mass=oneTurn(before[0].gap);
  const band=mass*2n>=focusDen?'high':mass*4n>=focusDen?'medium':'low';
  return {p,a,b,seed,band,group:band,shape:'choice-bank-only',phase:p.turnsRemaining>=22?'opening':'middle',
    before,pairs,banks:[true,false],mass:mass.toString(),oneTurn:Number(mass)/Number(focusDen)};
}
function scan(){
  const targetSeed=934303600,prior=JSON.parse(readFileSync(new URL('./local-sixes-choice-slack.json',import.meta.url)));
  const old=prior.rows.find(r=>r.seed===targetSeed);
  assert(old);const p={scorecard:old.scorecard,currentDice:old.dice,rollsRemaining:old.rollsRemaining,turnsRemaining:old.turnsRemaining};
  const target=row(p,next(p),guide(p),targetSeed);
  assert(target&&target.a.category==='choice'&&target.b.category==='sixes');
  assert.deepEqual([target.a.smallPoints,target.b.smallPoints],[29,24]);
  const pools={}, counts={}, games={}, shapes={};
  for(let i=0;i<cfg.games;i++){
    const seed=cfg.prefixSeed+i,stream=fairRollStream(seed),seen=new Set(),matched=new Set();
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    for(let turn=0;turn<17;turn++){
      const turnsRemaining=28-turn;let currentDice=stream[turn][0];
      const phase=turnsRemaining>=22?'opening':'middle';
      for(let j=0;j<3;j++){
        const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining},a=next(p);
        if(a.type==='SCORE_NOW'){
          const b=guide(p);
          if(a.category==='choice'&&b.type==='SCORE_NOW'&&b.category==='sixes'){
            const r=row(p,a,b,seed);
            if(r){
              const k=phase+':'+r.band;
              counts[k]=(counts[k]??0)+1;seen.add(k);
              if(!matched.has(phase)){
                matched.add(phase);
                (pools[k]??=[]).push({...r,hash:Math.imul(seed^(turn*137),0x9e3779b1)>>>0});
              }
            }
          }
          scorecard=applyScore(scorecard,currentDice,a);break;
        }
        assert(j<2);currentDice=applyReroll(currentDice,a.held,stream[turn][j+1]);
      }
    }
    for(const k of seen)games[k]=(games[k]??0)+1;
    for(const k of matched)shapes[k]=(shapes[k]??0)+1;
  }
  const distance=r=>Math.abs(r.p.turnsRemaining-20)+2*Math.abs(r.b.smallPoints-24)/6+
    Math.abs(r.a.smallPoints-29)/3+Math.abs(r.before[1].slots-3)+Math.abs(r.before[1].gap-66)/12;
  const roots=[{...target,id:0,reps:cfg.targetReps,distance:0}],used=new Set([targetSeed]);
  for(const [key,pool] of Object.entries(pools).sort(([a],[b])=>a.localeCompare(b))){
    for(const r of pool.sort((a,b)=>distance(a)-distance(b)||a.hash-b.hash)
       .filter(r=>!used.has(r.seed)).slice(0,cfg.perBand)){
      roots.push({...r,id:roots.length,reps:cfg.reps,distance:distance(r)});
      used.add(r.seed);
    }
  }
  assert.equal(roots.length,used.size);
  return {roots,counts,games,shapes};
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

    return {seed:r.seed,reps:r.reps,distance:r.distance,focusMass:r.mass,oneTurn:r.oneTurn,group:r.group,shape:r.shape,phase:r.phase,turnsRemaining:r.p.turnsRemaining,
      scorecard:r.p.scorecard,dice:r.p.currentDice,rollsRemaining:r.p.rollsRemaining,
      scores:actions.map(a=>a.smallPoints),banks:r.banks,before:r.before,after:r.pairs,difference};
  });
  return {rows,endpoints,coldCount};
}
if(!isMainThread)parentPort.postMessage(bench(...workerData));
else{
  const {roots,counts,games,shapes}=scan();
  const bin=process.argv[2];assert(bin);
  console.error(JSON.stringify({counts,games,shapes,seeds:roots.map(r=>r.seed)}));
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[bin,roots.filter((r,i)=>i%cfg.workers===w)]});
    worker.once('message',resolve);worker.once('error',reject);worker.once('exit',c=>{if(c)reject(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows);
  assert.equal(rows.length,roots.length);
  console.log(JSON.stringify({cfg,counts,games,shapes,focusDen:focusDen.toString(),rows,
    endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.coldCount,0)},null,2));
}
