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

const cfg={prefixSeed:931301000,controlSeed:931401000,workers:4,tail:7,reps:48,quota:2,prefixCap:1024};
const den=7776n**21n;
const {guide}=cachedV1Guide(1024);
function next(p){
  const a=guide(p);
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}
function select(){
  const groups=new Map(['stop','tripleHold'].map(k=>[k,[]])),roots=[];
  let scanned=0;
  for(let n=0;n<cfg.prefixCap&&roots.length<2*cfg.quota;n++){
    const seed=cfg.prefixSeed+n,stream=fairRollStream(seed);scanned++;
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    let picked=false;
    for(let turn=0;turn<7&&!picked;turn++){
      const turnsRemaining=28-turn;let currentDice=stream[turn][0];
      for(let j=0;j<3;j++){
        const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining},a=next(p);
        if(j===1&&!scorecard.fullHouse.includes(0)){
          const q=bpivScoreNow('fullHouse',currentDice,scorecard,turnsRemaining);
          const counts=Array.from({length:6},(_,i)=>currentDice.filter(d=>d===i+1).length);
          const triple=1+counts.indexOf(3);
          if(q?.smallPoints>0&&triple&&counts.includes(2)){
            const hold={type:'REROLL',held:Array(3).fill(triple)};
            const score={type:'SCORE_NOW',category:'fullHouse',smallPoints:q.smallPoints};
            const kind=actionId(a)===actionId(hold)?'tripleHold':actionId(a)===actionId(score)?'stop':null;
            if(kind&&groups.get(kind).length<cfg.quota){
              const r={seed,p,a,alt:[kind==='stop'?hold:score],group:kind,id:roots.length,triple};
              roots.push(r);groups.get(kind).push(r);picked=true;
            }
          }
        }
        if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,a);break;}
        assert(j<2);currentDice=applyReroll(currentDice,a.held,stream[turn][j+1]);
      }
    }
  }
  return {roots,scanned,counts:Object.fromEntries([...groups].map(([k,v])=>[k,v.length]))};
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
    const two=r.a.type==='REROLL'?r.a:r.alt[0], bank=r.a.type==='SCORE_NOW'?r.a:r.alt[0];
    const released=r.p.currentDice.flatMap((d,i)=>d===r.triple?[]:[i]);
    assert.equal(released.length,2);
    const one={type:'REROLL',held:[...two.held,r.p.currentDice[released[0]]]};
    const plans=[['one',one,[released[1]]],['two',two,released]].map(([name,hold,mask])=>{
      const outcomes=Array.from({length:6**mask.length},(_,k)=>{
        const outcomes=mask.map((_,i)=>Math.floor(k/6**i)%6+1);
        const innov=Array(5).fill(1);mask.forEach((v,i)=>{innov[v]=outcomes[i];});
        const dice=applyReroll(r.p.currentDice,hold.held,innov);
        const p={...r.p,currentDice:dice,rollsRemaining:0},a=next(p);
        assert.equal(a.type,'SCORE_NOW');
        return {p,a,innov};
      });
      const options={};
      for(const o of outcomes){const k=actionId(o.a);options[k]=(options[k]??0)+1;}
      return {name,hold,mask,outcomes,options};
    });
    const cards=new Map();
    function intern(card){
      const k=key(card);
      if(!cards.has(k))cards.set(k,{index:cards.size,card});
      return cards.get(k).index;
    }
    const qs=Array.from({length:cfg.reps},(_,i)=>{
      const stream=fairRollStream(cfg.controlSeed+r.id*1024+i);
      const stop=intern(suffixBoundary(r.p,bank,stream,cfg.tail,next));
      const ids=plans.map(plan=>plan.outcomes.map(o=>{
        const card=suffixBoundary(o.p,o.a,stream,cfg.tail,next);
        if(i===0){
          const forced=structuredClone(stream);
          forced[28-r.p.turnsRemaining][2]=o.innov;
          assert.deepEqual(suffixBoundary(r.p,plan.hold,forced,cfg.tail,next),card);
        }
        return intern(card);
      }));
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
    const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
    const differences=qs.map(({stop,ids})=>ids.map(v=>avg(v.map(id=>Number(nums[id]-nums[stop])/Number(den)))));
    const compare=values=>{
      const sum=summarize(values),se=(sum.approx95[1]-sum.mean)/1.96;
      return {...sum,strongLower:sum.mean-2.5*se,strongUpper:sum.mean+2.5*se};
    };
    return {seed:r.seed,group:r.group,turnsRemaining:r.p.turnsRemaining,dice:r.p.currentDice,bank:actionId(bank),
      one:actionId(one),two:actionId(two),oneVsBank:compare(differences.map(x=>x[0])),
      twoVsBank:compare(differences.map(x=>x[1])),oneVsTwo:compare(differences.map(x=>x[0]-x[1])),
      options:Object.fromEntries(plans.map(o=>[o.name,o.options]))};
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
