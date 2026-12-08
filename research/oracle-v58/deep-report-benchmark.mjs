import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isMainThread,parentPort,Worker,workerData } from 'node:worker_threads';
import { mathematicalReport,renderDanish } from './action-impact-report.mjs';
import { boundaryBatchValues,extendedBoundaryBatchValues } from './boundary-batch-values.mjs';
import { hybridActionReport,hybridEightOrSevenReport } from './hybrid-action-report.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const labels={12:'twelve',13:'thirteen',14:'fourteen'};
const refs=['twelve-turn-holdout-reference','thirteen-turn-holdout-reference',
  'thirteen-turn-holdout-retry-reference','thirteen-turn-budget-reference','fourteen-turn-holdout-reference'];
const design={samples:32,baselineTail:7,targetTail:8,eightCap:250000,timeout:120000,
  scope:'All 127 legal actions on eight cross-checked 12–14-turn fixtures; same archived seeds and paths at both horizons.',
  timing:'End-to-end offline rendering, baseline build vs extended build, alternating order. Repeat the entire report at seven if any eight-turn endpoint caps.'};
const fixedBudget={...design,
  scope:'Same eight archive fixtures. 7x32 vs 8x16 for roughly matched compute; 7x16 isolates the depth change.',
  timing:'End-to-end offline rendering, cycling arm order. Compare measured time, not an enforced shared deadline.',
  arms:{'7x32':[7,32],'7x16':[7,16],'8x16':[8,16]}};
const orders=[[0,1,2],[1,2,0],[2,0,1],[2,1,0],[1,0,2],[0,2,1]];
const value=f=>Number(f.numerator)/Number(f.denominator),sum=a=>a.reduce((s,n)=>s+n,0);
const median=a=>{const x=[...a].sort((a,b)=>a-b);return (x[(x.length-1)>>1]+x[x.length>>1])/2;};
function instance(input){
  const {ordinary,deep,seed,rolloutSeed,position,result,i,budget}=input;
  const truth=mathematicalReport(position,result);
  const known=new Map(truth.rows.map(x=>[x.id,x]));
  const armIds=Object.keys(fixedBudget.arms);
  const order=budget?orders[i%orders.length].map(j=>armIds[j]):i%2?[8,7]:[7,8];
  const reports={};
  const modes=order.map(arm=>{
    const [t,samples]=budget?fixedBudget.arms[arm]:[arm,design.samples];
    const start=performance.now();
    const options={samples,seed:rolloutSeed,lookup:(cards,tail)=>tail===8?
      extendedBoundaryBatchValues(deep,cards,tail,{cap:design.eightCap,timeout:design.timeout}):
      boundaryBatchValues(ordinary,cards,tail)};
    const report=t===8?hybridEightOrSevenReport(position,options):hybridActionReport(position,{...options,tail:7});
    const rendered=renderDanish(report),elapsedMs=performance.now()-start;
    assert.equal(report.method,'estimated');assert.deepEqual(report.certifiedBest,[]);
    assert(rendered.includes('sidste '+report.exactTailTurns+' ture'));
    const errors=report.rows.map(x=>x.finalBP-value(known.get(x.id).finalBP[0]));
    assert.equal(errors.length,known.size);
    const pairs=errors.flatMap((e,j)=>errors.slice(j+1).map(f=>Math.abs(e-f)));
    const lead=report.rows[0].id;
    reports[arm]=report;
    return {...(budget?{arm,samples}:{}),target:t,tail:report.exactTailTurns,fallback:report.boundaryFallback??null,elapsedMs,
      actions:errors.length,leading:lead,optimal:truth.certifiedBest.includes(lead),
      regret:value(known.get(lead).gapToBestBP[0]),
      boundaries:report.boundaryValueCount,digest:report.boundaryDigest,
      absoluteErrorSum:sum(errors.map(Math.abs)),pairs:pairs.length,pairErrorSum:sum(pairs)};
  }).sort((a,b)=>budget?armIds.indexOf(a.arm)-armIds.indexOf(b.arm):a.target-b.target);
  const extended=reports[budget?'8x16':8];
  if(extended.boundaryFallback){
    const {boundaryFallback,...common}=extended;
    assert.deepEqual(common,reports[budget?'7x16':7]);
  }
  return {seed,rolloutSeed,order,modes};
}
function summary(rows,budget){
  return Object.fromEntries((budget?Object.keys(fixedBudget.arms):[7,8]).map(key=>{
    const r=rows.map(x=>x.modes.find(x=>budget?x.arm===key:x.target===key));
    const t=budget?fixedBudget.arms[key][0]:key;
    const s=f=>sum(r.map(f));
    return [key,{boards:r.length,exactRequestedTail:s(x=>x.tail===t),fallbacks:s(x=>Boolean(x.fallback)),
      actions:s(x=>x.actions),boundaries:s(x=>x.boundaries),optimalLeaders:s(x=>x.optimal),
      meanRegret:s(x=>x.regret)/r.length,absoluteError:s(x=>x.absoluteErrorSum)/s(x=>x.actions),
      gapError:s(x=>x.pairErrorSum)/s(x=>x.pairs),medianMs:median(r.map(x=>x.elapsedMs)),
      maxMs:Math.max(...r.map(x=>x.elapsedMs))}];
  }));
}
function audit(rows,budget){
  const aggregate=summary(rows,budget),control=aggregate[budget?'7x32':7],benchmark=file('hybrid-action-report-benchmark');
  assert.equal(control.optimalLeaders,benchmark.summary[7].optimalLeaders);
  assert.equal(control.boundaries,benchmark.summary[7].boundaries);
  assert(Math.abs(control.gapError-benchmark.summary[7].gapErrorBP)<1e-12);
  if(budget){
    const before=file('deep-report-benchmark');
    for(const row of rows){
      const baseline=before.rows.find(x=>x.seed===row.seed);
      const measured=row.modes.find(x=>x.arm==='7x32');
      assert.equal(measured.digest,baseline.modes.find(x=>x.target===7).digest);
      assert.equal(row.rolloutSeed,baseline.rolloutSeed);
      for(const m of row.modes){
        assert.equal(m.samples,fixedBudget.arms[m.arm][1]);
        assert.equal(m.actions,measured.actions);
      }
    }
  }
  return aggregate;
}
if(isMainThread){
  const argv=process.argv.slice(2);
  const budget=argv[0]==='--budget';
  const [ordinary,deep]=budget?argv.slice(1):argv;
  const config=budget?fixedBudget:design;
  if(ordinary==='--frozen'){
    const a=JSON.parse(readFileSync(new URL(budget?'./deep-report-budget-results.json':'./deep-report-benchmark-results.json',import.meta.url)));
    assert.deepEqual(a.design,config);assert.deepEqual(a.summary,audit(a.rows,budget));
    console.log('PASS: frozen deep report and unchanged seven-turn control');
  }else{
    assert(ordinary&&deep);
    const baseline=file('action-impact-tail-tradeoff');
    const reference=new Map(refs.flatMap(n=>file(n).rows.map(r=>[r.seed,r.result])));
    const rows=await Promise.all(baseline.fixtures.map(([seed,rolloutSeed,turns],i)=>new Promise((resolve,reject)=>{
      const position=file(labels[turns]+'-turn-holdout').rows.find(x=>x.seed===seed).position;
      const w=new Worker(new URL(import.meta.url),{workerData:{ordinary,deep,seed,rolloutSeed,position,result:reference.get(seed),i,budget}});
      w.once('message',resolve);w.once('error',reject);w.once('exit',c=>{if(c)reject(Error('worker '+c));});
    })));
    console.log(JSON.stringify({design:config,summary:audit(rows,budget),rows},null,2));
  }
}else{
  const r=instance(workerData);
  console.error('completed',r.seed,r.modes.map(x=>[x.tail,Math.round(x.elapsedMs),x.fallback]));
  parentPort.postMessage(r);
}
