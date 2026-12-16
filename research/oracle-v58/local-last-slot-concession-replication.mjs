import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calcTotals,calculateScore} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

import {optimalThresholdMass,FOCUS_TURN_DENOMINATOR as focusDen} from './action-bellman.mjs';

const cfg={prefixSeed:933701000,controlSeed:933801000,games:3072,workers:8,tail:7,reps:64,targetReps:128};
const den=7776n**21n;
const {guide}=cachedV1Guide(1024);
function next(p){
  const a=guide(p);
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}
const focus = new Map();
function oneTurn(cat,need){
  const k=cat+':'+need;
  if(!focus.has(k)){
    const mass=optimalThresholdMass(cat,need);
    assert(mass>=0n&&mass<=focusDen);
    const face={fours:4,fives:5,sixes:6}[cat];
    if(face){
      const needDice=Math.ceil(need/face), coef=[1n,5n,10n,10n,5n,1n];
      const check=coef.reduce((s,n,i)=>i<needDice?s:s+n*91n**BigInt(i)*125n**BigInt(5-i),0n);
      assert.equal(mass,check);
    }
    if(cat==='choice'&&need===30)assert.equal(mass,91n**5n);
    focus.set(k,mass);
  }
  return focus.get(k);
}
function scan(){
  const groups={}, counts={}, frequencies={};
  const targetSeed=933501143;
  for(let i=-1;i<cfg.games;i++){
    const seed=i<0?targetSeed:cfg.prefixSeed+i,stream=fairRollStream(seed),seen=new Set();
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    for(let turn=0;turn<17;turn++){
      const turnsRemaining=28-turn;let currentDice=stream[turn][0];
      for(let j=0;j<3;j++){
        const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining},a=next(p);
        if(a.type==='SCORE_NOW'){
          const nums=['fours','fives','sixes'], phase=turnsRemaining>=22?'opening':'middle';
          const space=c=>scorecard[c].filter(v=>v===null).length;
          const gap=c=>BIG_POINT_RULES[c].threshold-scorecard[c].reduce((s,v)=>s+(v??0),0);
          const choice=calculateScore('choice',currentDice);
          if(a.smallPoints>0&&(a.category==='choice'||nums.includes(a.category))&&space('choice')&&gap('choice')>0&&choice!==25){
            const possible=nums.filter(c=>space(c)&&gap(c)>0&&(calculateScore(c,currentDice)??0)>0
              &&(a.category==='choice'||a.category===c));
            const odds=[];
            for(const number of possible){
              const value=calculateScore(number,currentDice), other=a.category==='choice'?number:'choice';
              const gapC=gap('choice'),gapN=gap(number), maxN={fours:20,fives:25,sixes:30}[number];
              if(choice>=gapC||value>=gapN||gapC>30*space('choice')||gapN>maxN*space(number))continue;
              const killsC=gapC-choice>30*(space('choice')-1),killsN=gapN-value>maxN*(space(number)-1);
              if(killsC===killsN)continue;
              const safe=killsC?number:'choice', doomed=killsC?'choice':number;
              if(space(doomed)!==1)continue;
              const mass=oneTurn(doomed,gap(doomed));
              odds.push({number,value,other,safe,doomed,mass,gapDoomed:gap(doomed),scarce:true});
            }
            odds.sort((x,y)=>Number(y.scarce)-Number(x.scarce)||gap(x.number)-x.value-(gap(y.number)-y.value)||x.number.localeCompare(y.number));
            const o=odds[0];
            if(o){
              const band=o.mass*4n>=focusDen?'high':'low';
              const verdict=a.category===o.safe?'already-preserves':'incumbent-concedes';
              const group=phase+'-'+verdict+'-'+band;
              counts[group]=(counts[group]??0)+1;seen.add(group);
              const hash=Math.imul(seed^(turn*137),0x9e3779b1)>>>0;
              const b={type:'SCORE_NOW',category:o.other,smallPoints:o.other==='choice'?choice:o.value};
              (groups[group]??=[]).push({seed,p,a,b,group,hash,number:o.number,safe:o.safe,doomed:o.doomed,mass:o.mass.toString(),gapDoomed:o.gapDoomed,
                gaps:[gap('choice'),gap(o.number)],slots:[space('choice'),space(o.number)],scores:[choice,o.value]});
            }
          }
          scorecard=applyScore(scorecard,currentDice,a);break;
        }
        assert(j<2);currentDice=applyReroll(currentDice,a.held,stream[turn][j+1]);
      }
    }
    for(const g of seen)frequencies[g]=(frequencies[g]??0)+1;
  }
  const all=groups['middle-already-preserves-low']??[];
  const eligible=all.filter(r=>r.a.category==='choice'&&r.doomed===r.number&&BigInt(r.mass)===91n**5n);
  const target=eligible.find(r=>r.seed===targetSeed&&r.p.turnsRemaining===13);
  assert(target&&target.number==='fives');
  assert.deepEqual(target.scores,[24,10]);
  const distance=r=>3*Math.abs(r.p.turnsRemaining-13)+5*Math.abs(r.slots[0]-target.slots[0])+
    Math.abs(r.gaps[0]-target.gaps[0])/3+Math.abs(r.scores[0]-target.scores[0])+
    4*Math.abs(r.scores[1]/{fours:4,fives:5,sixes:6}[r.number]-2);
  const used=new Set([targetSeed]),roots=[{...target,id:0,reps:cfg.targetReps,distance:0}],cohort={};
  for(const name of ['fives','fours','sixes']){
    const ordered=eligible.filter(r=>r.number===name&&r.seed!==targetSeed)
      .sort((a,b)=>distance(a)-distance(b)||a.hash-b.hash);
    cohort[name]={positions:ordered.length,games:new Set(ordered.map(r=>r.seed)).size};
    let picked=0;
    for(const r of ordered){
      if(used.has(r.seed))continue; used.add(r.seed);
      roots.push({...r,id:roots.length,reps:cfg.reps,distance:distance(r)});
      if(++picked===(name==='fives'?4:2))break;
    }
  }
  assert(roots.length>=3);
  return {roots,counts,frequencies,cohort};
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
    const delta=actions.map(a=>calcTotals(applyScore(r.p.scorecard,r.p.currentDice,a)));
    const realClosing=delta.map((d,i)=>d.categoryBigPoints[actions[i].category]-calcTotals(r.p.scorecard).categoryBigPoints[actions[i].category]);
    assert.deepEqual(realClosing,[0,0]);
    const feasible=actions.map(a=>{
      const after=applyScore(r.p.scorecard,r.p.currentDice,a);
      return ['choice',r.number].filter(c=>after[c].reduce((s,v)=>s+(v??{choice:30,fours:20,fives:25,sixes:30}[c]),0)>=BIG_POINT_RULES[c].threshold).length;
    });
    assert.equal(feasible[actions.findIndex(a=>a.category===r.safe)],2);
    assert.equal(feasible[actions.findIndex(a=>a.category===r.doomed)],1);
    return {seed:r.seed,reps:r.reps,distance:r.distance,choiceRow:r.p.scorecard.choice,numberRow:r.p.scorecard[r.number],id:r.id,group:r.group,turnsRemaining:r.p.turnsRemaining,dice:r.p.currentDice,
       from:r.a.category,to:r.b.category,number:r.number,safe:r.safe,doomed:r.doomed,focusMass:r.mass,gapDoomed:r.gapDoomed,focusProbability:Number(r.mass)/Number(focusDen),feasible,gaps:r.gaps,slots:r.slots,scores:r.scores,realClosing,difference};
  });
  return {rows,endpoints,coldCount};
}
if(!isMainThread)parentPort.postMessage(bench(...workerData));
else{
  const {roots,counts,frequencies,cohort}=scan();
  const bin=process.argv[2];assert(bin);
  console.error(JSON.stringify({cohort,seeds:roots.map(r=>r.seed)}));
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[bin,roots.filter((r,i)=>i%cfg.workers===w)]});
    worker.once('message',resolve);worker.once('error',reject);worker.once('exit',c=>{if(c)reject(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows).sort((a,b)=>a.id-b.id);
  assert.equal(rows.length,roots.length);
  console.log(JSON.stringify({cfg,focusDen:focusDen.toString(),cohort,rows,
    endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.coldCount,0)},null,2));
}
