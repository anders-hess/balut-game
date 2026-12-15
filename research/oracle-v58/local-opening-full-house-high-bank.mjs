import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={matchSeed:931501000,controlSeed:931601000,workers:4,tail:7,reps:64,targetReps:144,prefixCap:1024};
const den=7776n**21n;
const {guide}=cachedV1Guide(1024);
function next(p){
  const a=guide(p);
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}
function rootsFrom(seed){
  const stream=fairRollStream(seed), roots=[];
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let turn=0;turn<7;turn++){
    const turnsRemaining=28-turn;let currentDice=stream[turn][0];
    for(let j=0;j<3;j++){
      const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining},a=next(p);
      if(j===1&&a.type==='REROLL'&&a.held.length===3&&a.held.every(v=>v===a.held[0])
        &&a.held[0]>=4&&!scorecard.fullHouse.includes(0)){
        const triple=a.held[0],pair=currentDice.filter(d=>d!==triple);
        const q=bpivScoreNow('fullHouse',currentDice,scorecard,turnsRemaining);
        if(pair.length===2&&pair[0]===pair[1]&&q?.smallPoints>=25){
          roots.push({seed,p,a,alt:[{type:'SCORE_NOW',category:'fullHouse',smallPoints:q.smallPoints}],
            group:'tripleHold',triple,pair:pair[0]});
        }
      }
      if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,a);break;}
      assert(j<2);currentDice=applyReroll(currentDice,a.held,stream[turn][j+1]);
    }
  }
  return roots;
}
function select(){
  const target=rootsFrom(931301043).find(r=>r.p.turnsRemaining===25);
  assert(target&&target.triple===5&&target.pair===6&&target.alt[0].smallPoints===27);
  const candidates=[];
  for(let i=0;i<cfg.prefixCap;i++)candidates.push(...rootsFrom(cfg.matchSeed+i));
  const dist=r=>3*Math.abs(r.triple-target.triple)+3*Math.abs(r.pair-target.pair)+
    Math.abs(r.p.turnsRemaining-target.p.turnsRemaining)+
    Math.abs(r.p.scorecard.fives.filter(v=>v===null).length-target.p.scorecard.fives.filter(v=>v===null).length)+
    Math.abs(r.p.scorecard.fullHouse.filter(v=>v===null).length-target.p.scorecard.fullHouse.filter(v=>v===null).length);
  candidates.sort((a,b)=>dist(a)-dist(b)||a.seed-b.seed);
  const matches=candidates.filter((r,i)=>candidates.findIndex(s=>s.seed===r.seed)===i).slice(0,3);
  assert.equal(matches.length,3);
  return {roots:[target,...matches].map((r,id)=>({...r,id,reps:id?cfg.reps:cfg.targetReps,distance:dist(r)})),
    scanned:cfg.prefixCap,counts:{eligible:candidates.length,selected:matches.length}};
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
    const hold=r.a.type==='REROLL'?r.a:r.alt[0], bank=r.a.type==='SCORE_NOW'?r.a:r.alt[0];
    const released=r.p.currentDice.flatMap((d,i)=>d===r.triple?[]:[i]);
    assert.equal(released.length,2);
    const outcomes=Array.from({length:36},(_,k)=>{
      const [x,y]=[k%6+1,Math.floor(k/6)+1],innov=Array(5).fill(1);
      innov[released[0]]=x;innov[released[1]]=y;
      const dice=applyReroll(r.p.currentDice,hold.held,innov);
      const p={...r.p,currentDice:dice,rollsRemaining:0},a=next(p);
      assert.equal(a.type,'SCORE_NOW');
      const kind=x===r.triple&&y===r.triple?'five':x===r.triple||y===r.triple?'four':x===y?'house':'other';
      return {p,a,x,y,kind};
    });
    const cards=new Map();
    function intern(card){
      const k=key(card);
      if(!cards.has(k))cards.set(k,{index:cards.size,card});
      return cards.get(k).index;
    }
    const qs=Array.from({length:r.reps},(_,i)=>{
      const seed=cfg.controlSeed+r.id*1024+i,stream=fairRollStream(seed);
      const stop=intern(suffixBoundary(r.p,bank,stream,cfg.tail,next));
      const ids=outcomes.map((o,j)=>{
        if(i===0){
          const forced=structuredClone(stream),last=forced[28-r.p.turnsRemaining][2];
          last[released[0]]=o.x;last[released[1]]=o.y;
          const original=suffixBoundary(r.p,hold,forced,cfg.tail,next);
          assert.deepEqual(original,suffixBoundary(o.p,o.a,stream,cfg.tail,next));
        }
        return intern(suffixBoundary(o.p,o.a,stream,cfg.tail,next));
      });
      return {stop,ids};
    });
    const input=[...cards.values()].map(x=>x.card),nums=[];
    for(let i=0;i<input.length;i+=72){
      const batch=input.slice(i,i+72);
      const ex=boundaryBatchValues(bin,batch,cfg.tail,{mode:'shared',cap:100000,timeout:180000});
      const cold=boundaryBatchValues(bin,batch.slice(0,1),cfg.tail,{mode:'cold',cap:100000,timeout:180000});
      assert.equal(ex.denominator,den);assert.equal(ex.numerators[0],cold.numerators[0]);
      endpoints+=batch.length;coldCount++;nums.push(...ex.numerators);
    }
    const all=qs.map(({stop,ids})=>ids.map(id=>Number(nums[stop]-nums[id])/Number(den)));
    const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
    const bankVsHold=summarize(all.map(avg));
    const se=(bankVsHold.approx95[1]-bankVsHold.mean)/1.96;
    const cells=Object.fromEntries(['house','four','five','other'].map(kind=>{
      const ids=outcomes.flatMap((o,i)=>o.kind===kind?[i]:[]);
      return [kind,{weight:ids.length,mean:avg(all.map(xs=>avg(ids.map(i=>xs[i]))))}];
    }));
    assert(Math.abs(bankVsHold.mean-Object.values(cells).reduce((s,c)=>s+c.mean*c.weight/36,0))<1e-10);
    const options={};
    for(const o of outcomes){const k=actionId(o.a);options[k]=(options[k]??0)+1;}
    return {seed:r.seed,reps:r.reps,distance:r.distance,group:r.group,turnsRemaining:r.p.turnsRemaining,dice:r.p.currentDice,bank:actionId(bank),hold:actionId(hold),bankVsHold,
      strongLower:bankVsHold.mean-2.5*se,strongUpper:bankVsHold.mean+2.5*se,cells,options};
  });
  return {rows,endpoints,coldCount};
}
if(!isMainThread)parentPort.postMessage(bench(...workerData));
else{
  const {roots,scanned,counts}=select();
  const bin=process.argv[2];assert(bin);
  const dice=Array.from({length:36},(_,i)=>[1+i%6,1+Math.floor(i/6)]);
  const odds={sameNonTriple:dice.filter(([a,b])=>a===b&&a!==6).length,oneTriple:dice.filter(([a,b])=>(a===6)!==(b===6)).length,twoTriple:dice.filter(([a,b])=>a===6&&b===6).length,total:dice.length};
  assert.deepEqual(odds,{sameNonTriple:5,oneTriple:10,twoTriple:1,total:36});
  assert.equal(new Set(roots.map(r=>r.seed)).size,roots.length);
  console.error(JSON.stringify({scanned,counts,seeds:roots.map(r=>r.seed)}));
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[bin,roots.filter((r,i)=>i%cfg.workers===w)]});
    worker.once('message',resolve);worker.once('error',reject);worker.once('exit',c=>{if(c)reject(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows);
  assert.equal(rows.length,roots.length);
  console.log(JSON.stringify({cfg,scanned,counts,odds,rows,
    endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.coldCount,0)},null,2));
}
