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

const cfg={base:929401000,suffix:929501000,controlSeed:929601000,groups:4,perGroup:4,workers:8,tail:7,fit:16,control:96,rootLimit:2048,margin:.04};
const den=7776n**21n;
const {guide}=cachedV1Guide(1024);
function next(p){
  const a=guide(p);
  if(a.type!=='SCORE_NOW'||p.turnsRemaining<8||p.turnsRemaining>11)return expanded(p,a);
  const c=choose(p,a,0,1);
  return actionId(c)!==actionId(a)?c:slotOption(p,a,true);
}
const numbers=['fours','fives','sixes'];
const stratum=t=>t>=22?0:t>=17?1:t>=12?2:-1;
function select(){
  const roots=[],counts=Array(cfg.groups).fill(0);
  let scanned=0;
  for(;scanned<cfg.rootLimit&&roots.length<cfg.groups*cfg.perGroup;scanned++){
    const seed=cfg.base+scanned,stream=fairRollStream(seed);
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    main:for(let turn=0;turn<17;turn++){
      const turnsRemaining=28-turn,phase=stratum(turnsRemaining);
      let currentDice=stream[turn][0];
      for(let j=0;j<3;j++){
        const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining},a=next(p);
        if(a.type==='SCORE_NOW'){
          if(phase>=0&&a.smallPoints>0&&(a.category==='fullHouse'||numbers.includes(a.category))){
            const row=scorecard.fullHouse;
            const hs=bpivScoreNow('fullHouse',currentDice,scorecard,turnsRemaining);
            const byNumber=a.category!=='fullHouse',g=Number(phase!==0)*2+Number(byNumber);
            if(!row.includes(0)&&hs?.smallPoints>0&&counts[g]<cfg.perGroup){
              const viable=(c,q)=>{
                const f=4+numbers.indexOf(c),r=scorecard[c],slots=r.filter(v=>v===null).length;
                const gap=BIG_POINT_RULES[c].threshold-r.reduce((s,v)=>s+(v??0),0);
                return q?.smallPoints>=2*f&&gap>0&&gap<=slots*5*f;
              };
              const alt=byNumber?(viable(a.category,a)?[{type:'SCORE_NOW',category:'fullHouse',smallPoints:hs.smallPoints}]:[])
                :numbers.map(c=>({type:'SCORE_NOW',category:c,smallPoints:bpivScoreNow(c,currentDice,scorecard,turnsRemaining)?.smallPoints}))
                  .filter(b=>viable(b.category,b));
              if(alt.length){
                counts[g]++;roots.push({seed,p,a,alt,g,phase,byNumber,id:roots.length});break main;
              }
            }
          }
          scorecard=applyScore(scorecard,currentDice,a);break;
        }
        assert(j<2);
        currentDice=applyReroll(currentDice,a.held,stream[turn][j+1]);
      }
    }
  }
  assert(roots.length>0);
  assert.equal(new Set(roots.map(r=>r.seed)).size,roots.length);
  return {roots,scanned,counts};
}
const key=card=>{
  const {categoryTotals,totalSmall}=calcTotals(card);
  return [...CATEGORIES.map(c=>card[c].filter(v=>v===null).length),
    ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
    ...['straight','fullHouse','balut'].map(c=>card[c].filter(v=>v>0).length),totalSmall].join(',');
};
function bench(bin,roots){
  let endpoints=0,coldCount=0;
  function phase(r,actions,offset,count){
    const cards=new Map();
    function intern(card){
      const k=key(card);
      if(!cards.has(k))cards.set(k,{index:cards.size,card});
      return cards.get(k).index;
    }
    const qs=Array.from({length:count},(_,i)=>{
      const stream=fairRollStream((offset===0?cfg.suffix:cfg.controlSeed)+r.id*1024+i);
      return actions.map(a=>intern(suffixBoundary(r.p,a,stream,cfg.tail,next)));
    });
    const input=[...cards.values()].map(x=>x.card);
    const ex=boundaryBatchValues(bin,input,cfg.tail,{mode:'shared',cap:100000,timeout:180000});
    const cold=boundaryBatchValues(bin,input.slice(0,2),cfg.tail,{mode:'cold',cap:100000});
    assert.equal(ex.denominator,den);
    assert.deepEqual(ex.numerators.slice(0,2),cold.numerators);
    endpoints+=input.length;coldCount+=cold.numerators.length;
    return actions.slice(1).map((a,j)=>summarize(qs.map(q=>Number(ex.numerators[q[j+1]]-ex.numerators[q[0]])/Number(den))));
  }
  const rows=roots.map(r=>{
    const fit=phase(r,[r.a,...r.alt],0,cfg.fit);
    const best=fit.reduce((x,v,i)=>v.mean>fit[x].mean?i:x,0);
    // Control all nominees, even weaker ones, to expose selection bias. No tuning on this set.
    const [control]=phase(r,[r.a,r.alt[best]],512,cfg.control);
    const se=control.approx95?(control.approx95[1]-control.mean)/1.96:0;
    const conservative=control.mean-3.3*se;
    return {...r,from:actionId(r.a),nominee:actionId(r.alt[best]),fit,fitBest:fit[best].mean,control,
      conservative,admitted:fit[best].mean>=cfg.margin&&conservative>cfg.margin};
  });
  return {rows,endpoints,coldCount};
}
if(!isMainThread)parentPort.postMessage(bench(...workerData));
else{
  const {roots,scanned,counts}=select();
  const bin=process.argv[2];assert(bin);
  const chunks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[bin,roots.filter((r,i)=>i%cfg.workers===w)]});
    worker.once('message',resolve);worker.once('error',reject);worker.once('exit',c=>{if(c)reject(Error('worker '+c));});
  })));
  const rows=chunks.flatMap(c=>c.rows).sort((a,b)=>a.id-b.id);
  assert.equal(rows.length,roots.length);
  const summary=Object.fromEntries(['openingHouse','openingNumber','midgameHouse','midgameNumber','all'].map((name,g)=>{
    const h=rows.filter(r=>g===4||r.g===g);
    const nominees=h.filter(r=>r.fitBest>=cfg.margin);
    return [name,{n:h.length,nominated:nominees.length,admitted:h.filter(r=>r.admitted).length,
      controlPositive:nominees.filter(r=>r.control.mean>0).length,controlNegative:nominees.filter(r=>r.control.mean<0).length,
      rootAveragedControl:h.length?summarize(h.map(r=>r.fitBest>=cfg.margin?r.control.mean:0)):null,
      directControl:h.length?summarize(h.map(r=>r.control.mean)):null,
      worst:h.length?Math.min(...h.map(r=>r.control.mean)):null}];
  }));
  console.log(JSON.stringify({cfg,scanned,counts,denominator:String(den),summary,
    endpointQueries:chunks.reduce((s,c)=>s+c.endpoints,0),cold:chunks.reduce((s,c)=>s+c.coldCount,0),
    alternatives:rows.reduce((s,r)=>s+r.alt.length,0),rows},null,2));
}
