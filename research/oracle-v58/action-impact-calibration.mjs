import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { estimatedReports, mathematicalReport } from './action-impact-report.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { actionId } from './rollout-screen.mjs';

const budgets=[128,256,512];
const value=f=>Number(f.numerator)/Number(f.denominator);
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const cohorts=[
  ['twelve-turn-holdout',['twelve-turn-holdout-reference']],
  ['thirteen-turn-holdout',['thirteen-turn-holdout-reference','thirteen-turn-holdout-retry-reference','thirteen-turn-budget-reference']],
  ['fourteen-turn-holdout',['fourteen-turn-holdout-reference']],
];
function fixtures(){
  const out=cohorts.flatMap(([source,refs])=>{
    const map=new Map(file(source).rows.map(r=>[r.seed,r.position]));
    return refs.flatMap(ref=>file(ref).rows.map(({seed,result})=>{
      const position=map.get(seed);
      assert(position);
      return {fixtureSeed:seed,position,result,reference:ref};
    }));
  }).sort((a,b)=>a.fixtureSeed-b.fixtureSeed);
  assert.equal(new Set(out.map(x=>x.fixtureSeed)).size,out.length);
  return out.map((x,i)=>({...x,rolloutSeed:291100000+i*8192}));
}
function audit({fixtureSeed,position,result,reference,rolloutSeed}){
  const exact=mathematicalReport(position,result);
  const truth=new Map(exact.rows.map(x=>[x.id,x]));
  const v1=actionId(cachedV1Guide().guide(position));
  assert(truth.has(v1));
  const q=id=>value(truth.get(id).finalBP[0]);
  const regret=id=>value(truth.get(id).gapToBestBP[0]);
  const reports=estimatedReports(position,{budgets,seed:rolloutSeed});
  let previous=null;
  const sample=reports.map(r=>{
    const leader=r.rows[0].id;
    let materialPairs=0, wrongOrTied=0;
    for(let i=0;i<r.rows.length;i++)for(let j=i+1;j<r.rows.length;j++){
      const a=r.rows[i], b=r.rows[j];
      if(Math.abs(q(a.id)-q(b.id))<0.05)continue;
      materialPairs++;
      if(a.finalBP===b.finalBP || q(a.id)<q(b.id))wrongOrTied++;
    }
    const notes={samples:r.samples,leader,leaderRegretBP:regret(leader),
      exactLeader:exact.certifiedBest.includes(leader),
      exactLeaderInTopThree:r.rows.slice(0,3).some(x=>exact.certifiedBest.includes(x.id)),
      leaderChangedFromPrevious:previous===null?null:leader!==previous,
      materialPairs,wrongOrTied,
      values:r.rows.map(x=>({
        id:x.id,estimate:x.finalBP,exact:q(x.id),
        exactRegretBP:regret(x.id),gapToLeaderEstimateBP:x.gapToLeadingEstimateBP,
        ...(x.marginal95?{nominal95:x.marginal95}:{}),
      }))};
    previous=leader;
    return notes;
  });
  return {fixtureSeed,reference,rolloutSeed,turnsRemaining:position.turnsRemaining,
    rollsRemaining:position.rollsRemaining,exactBest:exact.certifiedBest,
    v1, v1ExactRegretBP:regret(v1),sample};
}
function summary(rows,i){
  const rs=rows.map(r=>r.sample[i]), a=rs.flatMap(r=>r.values);
  return {samples:budgets[i],roots:rows.length,actionValues:a.length,
    exactLeaders:rs.filter(x=>x.exactLeader).length,
    exactLeaderInTopThree:rs.filter(x=>x.exactLeaderInTopThree).length,
    changedLeaders:i?rs.filter(x=>x.leaderChangedFromPrevious).length:null,
    meanExactRegretBP:mean(rs.map(x=>x.leaderRegretBP)),
    maxExactRegretBP:Math.max(...rs.map(x=>x.leaderRegretBP)),
    worseThanV1:rs.filter((x,j)=>x.leaderRegretBP>rows[j].v1ExactRegretBP).length,
    exactMeanErrorBP:mean(a.map(x=>x.estimate-x.exact)),
    exactMeanAbsoluteErrorBP:mean(a.map(x=>Math.abs(x.estimate-x.exact))),
    exactInsideNominalInterval:a.filter(x=>x.nominal95&&x.exact>=x.nominal95[0]&&x.exact<=x.nominal95[1]).length,
    nonDegenerateNominalIntervals:a.filter(x=>x.nominal95).length,
    materialPairMisorderOrTie:rs.reduce((s,x)=>s+x.wrongOrTied,0),
    materialActionPairs:rs.reduce((s,x)=>s+x.materialPairs,0)};
}
if(isMainThread){
  const inputs=fixtures();
  const workers=Number(process.argv[2]??8);
  assert(Number.isSafeInteger(workers)&&workers>=1&&workers<=8);
  const chunks=Array.from({length:workers},(_,i)=>inputs.filter((_,k)=>k%workers===i));
  const rows=(await Promise.all(chunks.map(chunk=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:chunk});
    worker.once('message',resolve); worker.once('error',reject);
    worker.once('exit',code=>{if(code!==0)reject(new Error('worker exit '+code));});
  })))).flat().sort((a,b)=>a.fixtureSeed-b.fixtureSeed);
  assert.equal(rows.length,inputs.length);
  console.log(JSON.stringify({design:{
    source:'All independently cross-checked standard 12–14 turn holdouts; targeted positions excluded',
    comparison:'V1 continuation Monte Carlo vs exact optimal continuation, nested stream prefixes between budgets',
    baselineMeanExactRegretBP:mean(rows.map(x=>x.v1ExactRegretBP)),
  },summary:budgets.map((_,i)=>summary(rows,i)),rows},null,2));
}else{
  const rows=workerData.map(x=>{
    const row=audit(x);
    console.error('completed',row.fixtureSeed);
    return row;
  });
  parentPort.postMessage(rows);
}
