import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { nativeProbe } from './native-tail-probe.mjs';
import { CATEGORIES, BIG_POINT_RULES } from '../../src/logic/gameConstants.js';
import { calculateScore } from '../../src/logic/scoring.js';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { reachFirstRoll } from './eight-turn-expectation.mjs';

// Board-only scheduling proxies; none of these numbers is a Big Point bound
// or a certificate that the native solver will succeed/fail.
const possible = CATEGORIES.map(cat => {
  const values = new Set([0]);
  for (let h=0; h<7776; h++) {
    let n=h;
    const dice=Array.from({length:5},()=>{const d=n%6+1;n=Math.floor(n/6);return d;});
    const s=calculateScore(cat,dice);
    if(s!==null)values.add(s);
  }
  const sums=[[0]];
  for(let n=1;n<=4;n++)sums.push([...new Set(sums[n-1].flatMap(a=>[...values].map(b=>a+b)))]);
  return { max:Math.max(...values), sums };
});
const keys=['slotPatterns','rewardStates','rewardAndBonus'];
const sum=x=>x.reduce((a,b)=>a+(b??0),0);
export const slotPatterns=card=>CATEGORIES.reduce((n,cat)=>n*(1+card[cat].filter(v=>v===null).length),1)-1;
const selectedLimit=191; // trained once on the frozen 48-root design

export function boardCost(card) {
  const rows=CATEGORIES.map((cat,i)=>{
    const row=card[cat];
    const k=row.filter(x=>x===null).length;
    const initial=sum(row);
    const rule=BIG_POINT_RULES[cat];
    return {k,initial,rule,filledAlive:!row.includes(0),...possible[i]};
  });
  assert.equal(sum(rows.map(r=>r.k)),10);
  const initialTotal=sum(rows.map(r=>r.initial));
  const result={slotPatterns:0,rewardStates:0,rewardAndBonus:0};
  function visit(i,left,add,width) {
    if(i===rows.length){
      if(left===0)return;
      // Use a continuous interval for the small-point contribution. This
      // deliberately ignores coupling with category subtotals and the lattice.
      const phases=new Set();
      for(let t=initialTotal;t<=initialTotal+add;t++){
        const next=t<300?300:t<350?350:t<400?400:t<450?450:50*(Math.floor(t/50)+1);
        phases.add(t+left<next?-1:t<450?t:450+(t-450)%50);
      }
      result.slotPatterns++;
      result.rewardStates+=width;
      result.rewardAndBonus+=width*phases.size;
      return;
    }
    const {k,max,initial,rule,filledAlive,sums}=rows[i];
    for(let n=0;n<=k;n++){
      const leftInRow=k-n;
      let states=1;
      if(rule.type==='sum'&&leftInRow){
        const {threshold}=rule;
        states=new Set(sums[n].map(s=>{
          const t=initial+s;
          return t>=threshold||t+leftInRow*max<threshold?-1:t;
        })).size;
      }else if(rule.type==='filled'&&filledAlive&&leftInRow&&n){
        states=2;
      }
      visit(i+1,left+leftInRow*max,add+n*max,width*states);
    }
  }
  visit(0,0,0,1);
  assert.equal(result.slotPatterns,slotPatterns(card));
  return result;
}

const fixture=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const den=Number(7776n**29n);
const gain=r=>r.status==='SOLVED_INTEGER'?Number(BigInt(r.optimal)-BigInt(r.baseline))/den:0;
const percentile=(v,p)=>[...v].sort((a,b)=>a-b)[Math.ceil(p*v.length)-1];
function measure(rows,key,limit){
  const keep=rows.filter(r=>r[key]<=limit);
  const solved=keep.filter(r=>r.status==='SOLVED_INTEGER');
  return {
    attempted:keep.length, solved:solved.length, capped:keep.length-solved.length,
    gainWithTheoreticalNine:sum(keep.map(gain))/rows.length,
    archivedProbeMsPerRoot:sum(keep.map(r=>r.ms))/rows.length,
    archivedAttemptP95Ms:keep.length?percentile(keep.map(r=>r.ms),.95):null
  };
}
function materialize(f){
  assert.equal(f.design.turns,10);
  assert.equal(f.design.cap,250000);
  return f.rows.map((r,i)=>{
    assert.equal(r.seed,f.design.seedBase+i);
    const {guide}=cachedV1Guide();
    return {...r,...boardCost(reachFirstRoll(r.seed,guide,10,i%16===0).scorecard)};
  });
}
function evaluate(){
  const design=materialize(fixture('ten-turn-expectation'));
  const allDesign=measure(design,'slotPatterns',Infinity);
  // One threshold from the development set only: save the most measured
  // effort while retaining at least 95% of the exact comparator's tenth-turn gain.
  const trained=keys.map(key=>{
    const candidates=[...new Set(design.map(r=>r[key]))].map(limit=>({key,limit,design:measure(design,key,limit)}));
    return candidates.filter(c=>c.design.gainWithTheoreticalNine>=.95*allDesign.gainWithTheoreticalNine)
      .sort((a,b)=>a.design.archivedProbeMsPerRoot-b.design.archivedProbeMsPerRoot)[0];
  });
  const selected=[...trained].sort((a,b)=>a.design.archivedProbeMsPerRoot-b.design.archivedProbeMsPerRoot)[0];
  const holdout=materialize(fixture('ten-turn-recovery'));
  assert(holdout.every(r=>design.every(d=>r.seed!==d.seed)));
  const allHoldout=measure(holdout,'slotPatterns',Infinity);
  const held=measure(holdout,selected.key,selected.limit);
  assert(held.solved<=allHoldout.solved);
  return {allDesign,trained,selected:selected.key,allHoldout,held,
    skippedHoldout:holdout.filter(r=>r[selected.key]>selected.limit).map(r=>({seed:r.seed,status:r.status}))};
}
const freshDesign={seedBase:812222200,boards:32,workers:8,cap:250000,timeout:16000};
function freshBlock(binary,worker){
  const {guide}=cachedV1Guide();
  const out=[];
  for(let i=worker;i<freshDesign.boards;i+=freshDesign.workers){
    const seed=freshDesign.seedBase+i;
    const p=reachFirstRoll(seed,guide,10,i%16===0);
    const patterns=slotPatterns(p.scorecard);
    const start=performance.now();
    const q=nativeProbe(binary,p,freshDesign.cap,freshDesign.timeout,{maxTurns:10,withStopValues:true});
    const ms=performance.now()-start;
    out.push({seed,patterns,status:q.status,ms,...(q.states===undefined?{}:{states:q.states})});
  }
  return out;
}
function freshSummary(rows){
  assert.equal(rows.length,freshDesign.boards);
  rows.forEach((r,i)=>{
    assert.equal(r.seed,freshDesign.seedBase+i);
    assert(['SOLVED_INTEGER','STATE_LIMIT','TIMEOUT'].includes(r.status));
    assert(Number.isFinite(r.ms)&&r.ms>0);
    if(r.status==='SOLVED_INTEGER')assert(r.states<=freshDesign.cap);
  });
  const selected=rows.filter(r=>r.patterns<=selectedLimit);
  const probeStats=xs=>({
    attempted:xs.length,solved:xs.filter(r=>r.status==='SOLVED_INTEGER').length,
    capped:xs.filter(r=>r.status==='STATE_LIMIT').length,
    timeouts:xs.filter(r=>r.status==='TIMEOUT').length,
    meanProbeMsPerRoot:sum(xs.map(r=>r.ms))/rows.length,
    attemptedP95Ms:xs.length?percentile(xs.map(r=>r.ms),.95):null
  });
  return {all:probeStats(rows),selected:probeStats(selected),limit:selectedLimit};
}
if(!isMainThread)parentPort.postMessage(freshBlock(...workerData));
else if(process.argv[2]==='--fresh'){
  const binary=process.argv[3];
  assert(binary);
  const chunks=await Promise.all(Array.from({length:freshDesign.workers},(_,i)=>new Promise((res,rej)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:[binary,i]});
    w.once('message',res);w.once('error',rej);w.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=chunks.flat().sort((a,b)=>a.seed-b.seed);
  console.log(JSON.stringify({design:freshDesign,summary:freshSummary(rows),rows},null,2));
}else if(process.argv[2]==='--verify-fresh'){
  const f=fixture('ten-turn-admission-fresh');
  assert.deepEqual(f.design,freshDesign);
  assert.deepEqual(f.summary,freshSummary(f.rows));
  console.log('PASS: frozen fresh attempt accounting');
}else{
  const result=evaluate();
  assert.equal(result.selected,'slotPatterns');
  assert.equal(result.trained.find(x=>x.key===result.selected).limit,selectedLimit);
  if(process.argv[2]==='--verify'){
    assert.deepEqual(result,fixture('ten-turn-admission'));
    console.log('PASS: frozen admissibility design and independent replay');
  }else console.log(JSON.stringify(result,null,2));
}
