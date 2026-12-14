import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {cachedV1Guide,firstRollValueTable} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {rankScoreGaps,critical,floor} from './local-score-gap-gate.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {expanded,band} from './local-two-roll-zero-risk.mjs';

const nextOpportunity=process.env.ORACLE_NEXT_SCORE_OPPORTUNITY==='1';
const scoreGate=process.env.ORACLE_SCORE_GAP_GATE==='1';
assert(!(scoreGate&&nextOpportunity));
const cfg={rootBase:scoreGate?925101000:nextOpportunity?924901000:923201000,suffixBase:scoreGate?925201000:nextOpportunity?925001000:923301000,n:scoreGate?8:6,workers:8,tail:7,display:32,check:64};
const margin=.035;
const den=7776n**BigInt(3*cfg.tail);
const bp=n=>Number(n)/Number(den);
function replay(seed,h,k,guide){
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const stream=fairRollStream(seed);
  for(let turn=0;turn<17;turn++){
    let currentDice=stream[turn][0];
    for(let n=0;n<3;n++){
      const p={scorecard,currentDice,rollsRemaining:2-n,turnsRemaining:28-turn},a=guide(p);
      if(a.type==='SCORE_NOW'){
        const b=expanded(p,a);
        if(band(p.turnsRemaining)===h&&a.smallPoints>0&&(actionId(a)!==actionId(b))===k){
          const actions=CATEGORIES.map(category=>{
            const v=bpivScoreNow(category,currentDice,scorecard,p.turnsRemaining);
            return v&&{type:'SCORE_NOW',category,smallPoints:v.smallPoints,bpiv:v.bpiv};
          }).filter(v=>v&&(!(nextOpportunity||scoreGate)||v.smallPoints>0));
          if(actions.filter(x=>x.smallPoints>0).length>=2){
            const indices=[a,b].map(x=>actions.findIndex(y=>actionId(x)===actionId(y)));
            assert(indices.every(i=>i>=0));
            assert(Math.abs(a.bpiv-actions[indices[0]].bpiv)<1e-12);
            return {p,h,k,seed,actions,indices};
          }
        }
        scorecard=applyScore(scorecard,currentDice,b);
        break;
      }
      assert(n<2);
      currentDice=applyReroll(currentDice,a.held,stream[turn][n+1]);
    }
  }
  return null;
}
function collect(){
  const {guide}=cachedV1Guide(512),roots=[],scanned=[];
  for(const [j,h] of ['opening','midgame'].entries())for(const k of [false,true]){
    let count=0,i=0;
    for(;i<512&&count<cfg.n;i++){
      const r=replay(cfg.rootBase+4*i+2*j+Number(k),h,k,guide);
      if(r){roots.push(r);count++;}
    }
    assert.equal(count,cfg.n);
    scanned.push({h,k,seeds:i});
  }
  assert(cfg.rootBase+2048<cfg.suffixBase);
  return {scanned,roots:roots.map((x,i)=>({...x,i}))};
}
const direction=x=>!x.approx95?0:x.approx95[0]>0?1:x.approx95[1]<0?-1:0;
function audit(bin,input){
  const {guide}=cachedV1Guide(512),cont=p=>expanded(p,guide(p));
  return input.map(r=>{
    const [v1,rec]=r.indices;
    const offsets=nextOpportunity?r.actions.map(a=>{
      const after=applyScore(r.p.scorecard,r.p.currentDice,a);
      return firstRollValueTable(after,r.p.turnsRemaining-1).mean;
    }):null;
    const qs=offsets?r.actions.map((a,i)=>a.bpiv-r.actions[rec].bpiv+offsets[i]-offsets[rec]):null;
    const pick=qs?qs.reduce((best,q,i)=>q>qs[best]?i:best,rec):rec;
    const chosen=qs&&qs[pick]>margin?pick:rec;
    const cards=[];
    for(let j=0;j<cfg.display+cfg.check;j++){
      const stream=fairRollStream(cfg.suffixBase+128*r.i+j);
      for(const a of r.actions)cards.push(suffixBoundary(r.p,a,stream,cfg.tail,cont));
    }
    const ex=boundaryBatchValues(bin,cards,cfg.tail,{mode:'shared',cap:100000,timeout:140000});
    const cold=boundaryBatchValues(bin,cards.slice(0,2),cfg.tail,{mode:'cold',cap:100000});
    assert.equal(ex.denominator,den);
    assert.deepEqual(ex.numerators.slice(0,2),cold.numerators);
    const gapSamples=[];
    const values=r.actions.map((a,i)=>{
      const exactQs=Array.from({length:cfg.display+cfg.check},(_,j)=>ex.numerators[j*r.actions.length+i]);
      const ds=exactQs.map((q,j)=>q-ex.numerators[j*r.actions.length+rec]);
      if(scoreGate)gapSamples.push(ds.slice(0,cfg.display).map(bp));
      const display=summarize(ds.slice(0,cfg.display).map(bp)),check=summarize(ds.slice(cfg.display).map(bp));
      const total=panel=>bp(panel.reduce((s,n)=>s+n,0n))/panel.length;
      assert(Math.abs(total(ds.slice(cfg.display))-check.mean)<1e-12);
      return {id:actionId(a),bpiv:a.bpiv-r.actions[rec].bpiv,
        display,check,oneStep:qs?.[i],absoluteDisplay:total(exactQs.slice(0,cfg.display)),absoluteCheck:total(exactQs.slice(cfg.display)),
        sign:direction(display),checkSign:direction(check)};
    });
    assert.equal(values[rec].display.mean,0);
    assert.equal(values[rec].check.mean,0);
    const decisions=scoreGate?Object.fromEntries([8,16,32].map(n=>[n,rankScoreGaps(gapSamples,rec,n)])):undefined;
    return {...r,values,endpoints:cards.length,decisions,...(qs?{chosen,pick,margin,offsets}:{} )};
  });
}
if(!isMainThread)parentPort.postMessage(audit(...workerData));
else{
  assert(process.argv[2]&&cfg.display+cfg.check<=128);
  const {roots,scanned}=collect();
  const batches=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[process.argv[2],roots.filter((_,i)=>i%cfg.workers===w)]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=batches.flat().sort((a,b)=>a.i-b.i);
  assert.deepEqual(rows.map(x=>x.seed),roots.map(x=>x.seed));
  const summary=Object.fromEntries(((nextOpportunity||scoreGate)?['opening','midgame','combined']:['opening','midgame']).map(h=>{
    const g=rows.filter(r=>h==='combined'||r.h===h),d=g.flatMap(r=>r.values.filter((_,i)=>i!==r.indices[1]));
    const tagged=d.filter(v=>v.sign);
    const rmse=fn=>Math.sqrt(d.reduce((s,v)=>s+(fn(v)-v.check.mean)**2,0)/d.length);
    const policyStats=nextOpportunity?(()=>{
      const changed=g.filter(r=>r.chosen!==r.indices[1]);
      return {oneStepRMSE:rmse(v=>v.oneStep),changes:changed.length,
        lossPoints:changed.filter(r=>r.values[r.chosen].check.mean<0).length,
        acrossRoots:summarize(g.map(r=>r.values[r.chosen].check.mean)),
        onSwitch:summarize(changed.map(r=>r.values[r.chosen].check.mean)),
        worst:changed.map(r=>({seed:r.seed,turns:r.p.turnsRemaining,from:r.values[r.indices[1]].id,to:r.values[r.chosen].id,
          predicted:r.values[r.chosen].oneStep,check:r.values[r.chosen].check})).sort((a,b)=>a.check.mean-b.check.mean).slice(0,3)};
    })():{};
    const gateStats=scoreGate?Object.fromEntries([8,16,32].map(n=>{
      function check(key){
        const changed=g.filter(r=>r.decisions[n][key]!==r.indices[1]);
        const actual=r=>r.values[r.decisions[n][key]].check;
        return {changes:changed.length,lossPoints:changed.filter(r=>actual(r).mean<0).length,
          lossesResolved:changed.filter(r=>actual(r).approx95?.[1]<0).length,
          winsResolved:changed.filter(r=>actual(r).approx95?.[0]>0).length,
          acrossRoots:summarize(g.map(r=>actual(r).mean)),
          onSwitch:changed.length?summarize(changed.map(r=>actual(r).mean)):null,
          worst:changed.map(r=>({seed:r.seed,turns:r.p.turnsRemaining,from:r.values[r.indices[1]].id,
              to:r.values[r.decisions[n][key]].id,lower:r.decisions[n].lowers[r.decisions[n][key]],
              check:actual(r)})).sort((a,b)=>a.check.mean-b.check.mean).slice(0,2)};
      }
      return [n,{gate:check('pick'),naive:check('naive')}];
    })):undefined;
    return [h,{...policyStats,gateStats,roots:g.length,comparisons:d.length,directional:tagged.length,
      sameSign:tagged.filter(v=>Math.sign(v.check.mean)===v.sign).length,
      sameSignResolved:tagged.filter(v=>v.checkSign===v.sign).length,
      oppositeResolved:tagged.filter(v=>v.checkSign===-v.sign).length,
      oldRMSE:rmse(v=>v.bpiv),pairedRMSE:rmse(v=>v.display.mean),
      switchedVsV1:summarize(g.filter(r=>r.k).map(r=>-r.values[r.indices[0]].check.mean))}];
  }));
  console.log(JSON.stringify({cfg,gating:scoreGate?{critical,floor}:undefined,denominator:String(den),scanned,summary,endpoints:rows.reduce((s,r)=>s+r.endpoints,0)},null,2).slice(0,-2)+',\n  "rows":[\n'+rows.map(x=>'    '+JSON.stringify(x)).join(',\n')+'\n  ]\n}');
}
