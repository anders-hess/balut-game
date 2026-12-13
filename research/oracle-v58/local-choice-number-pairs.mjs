import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {scoreCell} from '../../src/logic/oracle/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const cfg={windows:[[22,24],[15,18]],perDirection:16,rootBase:918401000,
  diceBase:918501000,search:16,holdout:24,tail:7,floor:.1,workers:8};
const den=7776n**BigInt(3*cfg.tail);
const bp=n=>Number(n)/Number(den);
const blank=()=>Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
function pair(p,a){
  if(a.smallPoints===0||!p.scorecard.choice.includes(null))return null;
  const opts=CATEGORIES.filter(category=>p.scorecard[category].includes(null))
    .map(category=>({type:'SCORE_NOW',category,smallPoints:scoreCell(category,p.currentDice),
      value:bpivScoreNow(category,p.currentDice,p.scorecard,p.turnsRemaining).bpiv}));
  const choice=opts.find(o=>o.category==='choice');
  if(choice.smallPoints===0)return null;
  const bestOther=opts.filter(o=>['fives','sixes'].includes(o.category)&&o.smallPoints>0)
    .reduce((b,o)=>(!b||o.value>b.value)?o:b,null);
  if(!bestOther)return null;
  const choices=[choice,bestOther];
  const base=choices.findIndex(o=>actionId(o)===actionId(a));
  if(base<0)return null;
  return {choices,base};
}
// First eligible stop on each natural V1 prefix; never select roots by suffix.
function roots(){
  const {guide}=cachedV1Guide(512),out=[];
  for(const [h,[lo,hi]] of cfg.windows.entries()){
    const found=[0,0];
    for(let i=0;i<2048&&found.some(n=>n<cfg.perDirection);i++){
      const seed=cfg.rootBase+2*i+h,stream=fairRollStream(seed);
      let card=blank(),use=false;
      for(let t=0;t<=28-lo&&!use;t++){
        let currentDice=stream[t][0];
        for(let j=0;j<3;j++){
          const p={scorecard:card,currentDice,rollsRemaining:2-j,turnsRemaining:28-t},a=guide(p);
          if(a.type==='SCORE_NOW'){
            if(p.turnsRemaining<=hi){
              const f=pair(p,a);
              if(f){
                use=true;
                if(found[f.base]<cfg.perDirection){out.push({i:out.length,seed,h,p,...f});found[f.base]++;}
              }
            }
            card=applyScore(card,currentDice,a);break;
          }
          assert(a.type==='REROLL'&&j<2);
          currentDice=applyReroll(currentDice,a.held,stream[t][j+1]);
        }
      }
    }
    assert.deepEqual(found,[cfg.perDirection,cfg.perDirection]);
  }
  assert.equal(new Set(out.map(r=>r.seed)).size,out.length);
  return out;
}
function block(bin,roots){
  const {guide}=cachedV1Guide(512);
  return roots.map(({i,seed,h,p,base,choices},idx)=>{
    const cards=[];
    const gap=[[],[]];
    const total=cfg.search+cfg.holdout;
    for(let j=0;j<total;j++){
      const stream=fairRollStream(cfg.diceBase+64*i+j);
      for(const a of choices)cards.push(suffixBoundary(p,a,stream,cfg.tail,guide));
    }
    const exact=boundaryBatchValues(bin,cards,cfg.tail,{cap:100000});
    assert.equal(exact.denominator,den);
    if(idx===0)assert.deepEqual(exact.numerators.slice(0,2),
      boundaryBatchValues(bin,cards.slice(0,2),cfg.tail,{mode:'cold',cap:100000}).numerators);
    for(let j=0;j<total;j++)gap[j<cfg.search?0:1].push(
      exact.numerators[2*j+1-base]-exact.numerators[2*j+base]);
    const summaries=gap.map((g,k)=>{
      const s=summarize(g.map(bp));
      const n=k?cfg.holdout:cfg.search;
      assert.equal(g.length,n);
      const sum=g.reduce((a,b)=>a+b,0n);
      assert(Math.abs(bp(sum)/n-s.mean)<1e-12);
      return {...s,sum:String(sum)};
    });
    const [search,holdout]=summaries;
    return {i,seed,h,p,base,actions:choices.map(actionId),search,holdout,
      change:search.mean>=cfg.floor,endpoints:cards.length};
  });
}
if(!isMainThread)parentPort.postMessage(block(...workerData));
else{
  assert(process.argv[2]&&cfg.search+cfg.holdout<=64);
  const input=roots();
  assert(cfg.rootBase+4096<cfg.diceBase);
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[process.argv[2],input.filter((_,i)=>i%cfg.workers===w)]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flat().sort((a,b)=>a.i-b.i);
  assert.deepEqual(rows.map(x=>x.seed),input.map(x=>x.seed));
  const summary=cfg.windows.flatMap((_,h)=>[0,1].map(base=>{
    const group=rows.filter(x=>x.h===h&&x.base===base),changed=group.filter(x=>x.change);
    const wins=changed.filter(x=>x.holdout.mean>0),losses=changed.filter(x=>x.holdout.mean<0);
    return {h,base,roots:group.length,forced:summarize(group.map(x=>x.holdout.mean)),
      changed:changed.length,wins:wins.length,losses:losses.length,
      discovery:summarize(group.map(x=>x.change?x.search.mean:0)),
      validation:summarize(group.map(x=>x.change?x.holdout.mean:0)),
      selectedMeans:changed.length?summarize(changed.map(x=>x.holdout.mean)):null,
      worst:losses.sort((a,b)=>a.holdout.mean-b.holdout.mean).slice(0,3).map(x=>x.i)};
  }));
  console.log(JSON.stringify({cfg,denominator:String(den),summary},null,2).slice(0,-2)+',\n  "rows":[\n'+rows.map(x=>'    '+JSON.stringify(x)).join(',\n')+'\n  ]\n}');
}
