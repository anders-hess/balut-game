import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={prefixSeed:935201000,controlSeed:935301000,games:4096,workers:8,tail:7,reps:32,perStratum:4};
const den=7776n**21n;
const {guide}=cachedV1Guide(1024);
function next(p){
  const a=guide(p);
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}

function scan(){
  const pools={}, counts={}, freq={};
  for(let i=0;i<cfg.games;i++){
    const seed=cfg.prefixSeed+i,stream=fairRollStream(seed),seen=new Set(),first=new Set();
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    for(let turn=0;turn<17;turn++){
      const turnsRemaining=28-turn;let currentDice=stream[turn][0];
      const phase=turnsRemaining>=22?'opening':'middle';
      for(let j=0;j<3;j++){
        const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining},a=guide(p),step=next(p);
        if(j===1&&scorecard.choice.includes(null)){
          const face=[4,5,6].find(f=>currentDice.filter(x=>x===f).length===3);
          if(face){
            const singles=currentDice.filter(x=>x!==face).sort((a,b)=>a-b);
            if(singles[0]!==singles[1]&&singles[1]>=5){
              const third=Array(3).fill(face),protectedHold=[...third,singles[1]].sort((a,b)=>a-b);
              const held=a.held?.slice().sort((a,b)=>a-b).join(',');
              const mode=a.type==='SCORE_NOW'?'stop':
                held===third.join(',')?'triple':held===protectedHold.join(',')?'protect':'other';
              const group=phase+':'+mode;
              counts[group]=(counts[group]??0)+1;seen.add(group);
              if((mode==='triple'||mode==='protect')&&!first.has(group)){
                first.add(group);
                (pools[group]??=[]).push({p,third,protectedHold,mode,seed,group,face,high:singles[1],hash:Math.imul(seed^(turn*137),0x9e3779b1)>>>0});
              }
            }
          }
        }
        if(step.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,step);break;}
        assert(j<2);currentDice=applyReroll(currentDice,step.held,stream[turn][j+1]);
      }
    }
    for(const g of seen)freq[g]=(freq[g]??0)+1;
  }
  const picked=[],used=new Set();
  for(const [g,pool] of Object.entries(pools).sort(([a],[b])=>a.localeCompare(b))){
    for(const r of pool.sort((a,b)=>a.hash-b.hash).filter(r=>!used.has(r.seed)).slice(0,cfg.perStratum)){
      used.add(r.seed);picked.push({...r,id:picked.length});
    }
  }
  return {roots:picked,counts,freq};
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
    const stop={...r.p,rollsRemaining:0};
    const legal=[r.third,r.protectedHold].map(held=>{
      const pattern=applyReroll(stop.currentDice,held,Array(5).fill(0));
      const n=5-held.length;
      const outcomes=Array.from({length:6**n},(_,i)=>{
        let k=i;
        const p={...stop,currentDice:pattern.map(x=>{if(x)return x;const v=k%6+1;k=Math.floor(k/6);return v;})};
        assert.equal(k,0);
        return {p,a:next(p)};
      });
      return outcomes;
    });
    assert.deepEqual(legal.map(a=>a.length),[36,6]);
    const stats=legal.map(group=>{
      const choices=group.map(({p})=>p.currentDice.reduce((a,b)=>a+b,0));
      const need=100-r.p.scorecard.choice.reduce((a,b)=>a+(b??0),0);
      return {choiceFloor:Math.min(...choices),choiceHits:choices.filter(x=>x>=need).length,
        baluts:group.filter(({p})=>new Set(p.currentDice).size===1).length,
        size:group.length,scoreCategories:group.reduce((a,{a:s})=>({...a,[s.category]:(a[s.category]??0)+1}),{})};
    });
    assert.equal(stats[0].baluts,1);assert.equal(stats[1].baluts,0);
    assert.deepEqual(stats.map(x=>x.choiceFloor),[3*r.face+2,3*r.face+r.high+1]);
    const cards=new Map();
    function intern(card){
      const k=key(card);
      if(!cards.has(k))cards.set(k,{index:cards.size,card});
      return cards.get(k).index;
    }
    const qs=Array.from({length:cfg.reps},(_,i)=>{
      const stream=fairRollStream(cfg.controlSeed+r.id*1024+i);
      return legal.map(group=>group.map(({p,a})=>intern(suffixBoundary(p,a,stream,cfg.tail,next))));
    });
    const input=[...cards.values()].map(x=>x.card),nums=[];
    for(let i=0;i<input.length;i+=72){
      const batch=input.slice(i,i+72);
      const ex=boundaryBatchValues(bin,batch,cfg.tail,{mode:'shared',cap:100000,timeout:180000});
      const cold=boundaryBatchValues(bin,batch.slice(0,1),cfg.tail,{mode:'cold',cap:100000,timeout:180000});
      assert.equal(ex.denominator,den);assert.equal(ex.numerators[0],cold.numerators[0]);
      endpoints+=batch.length;coldCount++;nums.push(...ex.numerators);
    }
    const sum=oids=>oids.reduce((n,i)=>n+nums[i],0n);
    const difference=summarize(qs.map(([triple,protect])=>Number(6n*sum(protect)-sum(triple))/Number(36n*den)));
    return {id:r.id,seed:r.seed,group:r.group,face:r.face,high:r.high,turnsRemaining:r.p.turnsRemaining,scorecard:r.p.scorecard,
      dice:r.p.currentDice,stats,difference};
  });
  return {rows,endpoints,coldCount};
}
if(!isMainThread)parentPort.postMessage(bench(...workerData));
else{
  const {roots,counts,freq}=scan();
  const bin=process.argv[2];assert(bin);
  console.error(JSON.stringify({counts,freq,seeds:roots.map(r=>r.seed)}));
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[bin,roots.filter((r,i)=>i%cfg.workers===w)]});
    worker.once('message',resolve);worker.once('error',reject);worker.once('exit',c=>{if(c)reject(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows).sort((a,b)=>a.id-b.id);
  assert.equal(rows.length,roots.length);
  console.log(JSON.stringify({cfg,counts,freq,rows,
    endpoints:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.coldCount,0)},null,2));
}
