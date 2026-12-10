import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcTotals } from '../../src/logic/scoring.js';
import { evaluate } from './action-bellman.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { reachFirstRoll } from './eight-turn-expectation.mjs';
import { applyScore, suffixScore } from './rollout-screen.mjs';
import { applyReroll, fairRollStream, summarize } from './paired-benchmark.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const design={seedBase:812310800,stride:128,discovery:16,combined:32,workers:8,confirmationMinBP:.1};
const fixtures=file('eleven-turn-cheap-calibration').rows;
const mean=a=>a.reduce((s,n)=>s+n,0)/a.length;
const variance=a=>{
  const m=mean(a);return a.reduce((s,n)=>s+(n-m)**2,0)/(a.length-1);
};
const pct=(xs,p)=>[...xs].sort((a,b)=>a-b)[Math.ceil(xs.length*p)-1];
const kind=id=>id.startsWith('hold:')?'hold':id.endsWith(':0')?'scratch':'score';

// Share identical continuations among forced actions for one stream.
// Keep the full cell ordering and the actual dice ordering in the key;
// sorted dice can break V1 tie order. No memo survives to a new stream.
function oneStream(root,stream,guide){
  const cache=new Map();
  let hits=0;
  function apply(card,dice,t,j,a){
    if(a.type==='SCORE_NOW'){
      const next=applyScore(card,dice,a);
      return t===27?calcTotals(next).totalBig:play(next,stream[t+1][0],t+1,0);
    }
    assert(j<2);
    return play(card,applyReroll(dice,a.held,stream[t][j+1]),t,j+1);
  }
  function play(card,dice,t,j){
    const key=t+':'+j+':'+dice.join('')+':'+CATEGORIES.map(c=>card[c].join(',')).join('|');
    if(cache.has(key)){hits++;return cache.get(key);}
    const a=guide({scorecard:card,currentDice:dice,turnsRemaining:28-t,rollsRemaining:2-j});
    const v=apply(card,dice,t,j,a);
    cache.set(key,v);
    return v;
  }
  return {value:a=>apply(root.scorecard,root.currentDice,28-root.turnsRemaining,2-root.rollsRemaining,a),hits:()=>hits};
}

function pairedStats(ids,samples,v1,truth){
  const n=samples[0].length;
  const stats=samples.map(mean),base=ids.indexOf(v1);
  assert(base>=0&&samples.every(a=>a.length===n));
  const baseline=samples[base],pair=ids.map((id,i)=>{
    const delta=stats[i]-stats[base];
    const diffs=samples[i].map((s,j)=>s-baseline[j]);
    assert(Math.abs(delta-mean(diffs))<1e-12);
    const err=Math.abs(delta-(truth[id]-truth[v1]));
    return {id,delta,err,pairedVar:variance(diffs),uncoupledVar:variance(samples[i])+variance(baseline)};
  });
  const ranked=[...pair].sort((a,b)=>b.delta-a.delta||(a.id===v1?-1:b.id===v1?1:a.id.localeCompare(b.id)));
  return {id:ranked[0].id,error:mean(pair.map(x=>x.err)),
    meanAbsoluteError:mean(ids.map((id,i)=>Math.abs(stats[i]-truth[id]))),
    meanBias:mean(ids.map((id,i)=>stats[i]-truth[id])),
    errorByKind:Object.fromEntries(['hold','score','scratch'].map(k=>{
      const a=pair.filter(x=>kind(x.id)===k);return [k,[a.length,a.reduce((s,x)=>s+x.err,0)]];
    })),
    // Exclude self comparisons from variance accounting.
    pairedVariance:mean(pair.filter(x=>x.id!==v1).map(x=>x.pairedVar)),
    uncoupledVariance:mean(pair.filter(x=>x.id!==v1).map(x=>x.uncoupledVar))};
}
function block(worker){
  const rows=[];
  for(let i=worker;i<fixtures.length;i+=design.workers){
    const f=fixtures[i],{guide}=cachedV1Guide(512),p=reachFirstRoll(f.seed,guide,11,i%8===0);
    const actions=evaluate({...p,lookahead:1}).actions;
    const ids=actions.map(a=>a.id),base=ids.indexOf(f.v1);
    assert.deepEqual([...ids].sort(),Object.keys(f.truth).sort());
    const all=ids.map(()=>[]),timing={};
    const start=performance.now();
    let hits=0,audits=0;
    for(let j=0;j<design.combined;j++){
      const stream=fairRollStream(design.seedBase+i*design.stride+j);
      const runner=oneStream(p,stream,guide);
      actions.forEach((a,k)=>all[k].push(runner.value(a)));
      hits+=runner.hits();
      if(j===0)for(const k of new Set([0,base,actions.length-1])){
        assert.equal(all[k][j],suffixScore(p,actions[k],stream,guide));audits++;
      }
      if([design.discovery,design.combined].includes(j+1))timing[j+1]=performance.now()-start;
    }
    const first=pairedStats(ids,all.map(x=>x.slice(0,design.discovery)),f.v1,f.truth);
    const combined=pairedStats(ids,all,f.v1,f.truth);
    const selected=ids.indexOf(first.id);
    const confirmation=summarize(all[selected].slice(design.discovery).map((s,j)=>s-all[base][design.discovery+j]));
    const confirmed=confirmation.mean>=design.confirmationMinBP&&(confirmation.approx95?.[0]??-Infinity)>0;
    rows.push({seed:f.seed,first,combined,confirmation,gated:confirmed?first.id:f.v1,timing,hits,audits});
  }
  return rows;
}
function summary(rows){
  assert.deepEqual(rows.map(r=>r.seed),fixtures.map(f=>f.seed));
  const modes=['first','combined','gated'];
  const choice=(r,mode)=>mode==='gated'?r.gated:r[mode].id;
  return {roots:rows.length,actions:fixtures.reduce((n,f)=>n+Object.keys(f.truth).length,0),
    replayAudits:rows.reduce((n,r)=>n+r.audits,0),suffixHits:rows.reduce((n,r)=>n+r.hits,0),
    ranks:Object.fromEntries(modes.map(mode=>{
      const regrets=rows.map((r,i)=>{
        const id=choice(r,mode);
        assert(Object.hasOwn(fixtures[i].regrets,id));
        return fixtures[i].regrets[id];
      });
      const improvements=regrets.map((r,i)=>fixtures[i].regrets[fixtures[i].v1]-r);
      return [mode,{overrides:rows.filter((r,i)=>choice(r,mode)!==fixtures[i].v1).length,
        better:improvements.filter(x=>x>0).length,worse:improvements.filter(x=>x<0).length,
        optimal:regrets.filter(x=>x===0).length,meanRegret:mean(regrets),versusV1:summarize(improvements)}];
    })),
    calibration:['first','combined'].map((m,index)=>{
      const modes=rows.map(r=>r[m]),n=index?design.combined:design.discovery;
      return {paths:n,meanGapErrorAgainstV1:mean(modes.map(r=>r.error)),
        meanAbsoluteError:mean(modes.map(r=>r.meanAbsoluteError)),meanBias:mean(modes.map(r=>r.meanBias)),
        pairedVariance:mean(modes.map(r=>r.pairedVariance)),uncoupledVariance:mean(modes.map(r=>r.uncoupledVariance)),
        medianMs:pct(rows.map(r=>r.timing[n]),.5),p95Ms:pct(rows.map(r=>r.timing[n]),.95),
        gapByKind:Object.fromEntries(['hold','score','scratch'].map(k=>{
          const x=modes.map(r=>r.errorByKind[k]);
          return [k,x.reduce((s,v)=>s+v[1],0)/x.reduce((s,v)=>s+v[0],0)];
        }))};
    })};
}
if(!isMainThread)parentPort.postMessage(block(workerData));
else if(process.argv[2]==='--frozen'){
  const f=file('eleven-turn-paired-gap');
  assert.deepEqual(f.design,design);
  assert.deepEqual(f.summary,summary(f.rows));
  console.log('PASS: frozen paired gaps and independent confirmation');
}else{
  const chunks=await Promise.all(Array.from({length:design.workers},(_,i)=>new Promise((res,rej)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:i});
    w.once('message',res);w.once('error',rej);w.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const keyed=new Map(chunks.flat().map(r=>[r.seed,r]));
  const rows=fixtures.map(f=>keyed.get(f.seed));
  console.log(JSON.stringify({design,summary:summary(rows)},null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
