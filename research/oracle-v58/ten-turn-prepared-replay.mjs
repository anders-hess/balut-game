import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {reachFirstRoll} from './eight-turn-expectation.mjs';
import {renderImpactVsV1Danish} from './exact-impact-vs-v1.mjs';
import {preparedPlayerImpact,preparePlayerImpact} from './prepared-player-impact.mjs';

const cfg={windows:[0,1000,3000,5000,7500,10000,15000],cap:250000};
const load=name=>readFileSync(name,'utf8').trim().split('\n').map(JSON.parse);
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const noNumbers=r=>{
  assert.equal(r.method,'unavailable');
  assert.equal(r.recommendedId,r.v1ActionId);
  assert(!('rows' in r)&&!renderImpactVsV1Danish(r).includes('Forskel fra v1'));
};
const [mode,...args]=process.argv.slice(2);
if(mode==='measure'){
  const [binary,baseFile,start,end]=args;
  const rows=load(baseFile),{guide}=cachedV1Guide();
  for(let i=Number(start);i<Number(end);i++){
    const {seed,runs}=rows[i],p=reachFirstRoll(seed,guide,10);
    const job=preparePlayerImpact(binary,p.scorecard,{cap:cfg.cap});
    const prepMs=job.completedAtMs-job.startedAtMs;
    const final=preparedPlayerImpact(p,job,job.completedAtMs);
    assert.equal(final.v1ActionId,runs[cfg.cap].v1);
    let delta='0',qHash=null,actions=0,displayMs=null;
    if(final.method==='exact'){
      qHash=hash(final.rows);actions=final.rows.length;
      if(runs[cfg.cap].status==='EXACT')assert.equal(qHash,runs[cfg.cap].qHash);
      delta=final.rows.find(a=>a.id===final.recommendedId).deltaVsV1BP.numerator;
      const t=performance.now();
      for(let j=0;j<8;j++)renderImpactVsV1Danish(preparedPlayerImpact(p,job,job.completedAtMs));
      displayMs=(performance.now()-t)/8;
    }else noNumbers(final);
    const outcomes={};
    for(const window of cfg.windows){
      const outcome=preparedPlayerImpact(p,job,job.startedAtMs+window);
      if(outcome.method==='exact')assert.deepEqual(final,outcome);
      else {
        noNumbers(outcome);
        assert.equal(outcome.reason,window>=prepMs?job.plan.status:'PREPARATION_PENDING');
      }
      outcomes[window]=outcome.method==='exact'?'EXACT':outcome.reason;
    }
    console.log(JSON.stringify({seed,prepMs,displayMs,actions,delta,qHash,final:job.plan.status,
      cold:runs[cfg.cap].status,outcomes}));
  }
}else{
  assert.equal(mode,'report');
  const rs=load(args[0]),base=load(args[1]);
  assert.equal(rs.length,base.length);assert.equal(rs.length,48);
  for(const [i,r] of rs.entries()){
    assert.equal(r.seed,base[i].seed);
    if(r.qHash&&base[i].runs[cfg.cap].qHash)assert.equal(r.qHash,base[i].runs[cfg.cap].qHash);
  }
  const exact=rs.filter(r=>r.qHash),bp=r=>Number(BigInt(r.delta))/Number(7776n**29n);
  const median=xs=>[...xs].sort((a,b)=>a-b)[Math.ceil(xs.length*.5)-1]??null;
  const improved=exact.filter(r=>r.delta!=='0');
  const describe=list=>({exact:list.length,better:list.filter(r=>r.delta!=='0').length,
    meanGain:list.reduce((s,r)=>s+bp(r),0)/rs.length});
  const payload={n:rs.length,cfg,fullyPrepared:describe(exact),medianPrepMs:median(exact.map(r=>r.prepMs)),
    medianLookupAndRenderMs:median(exact.map(r=>r.displayMs)),medianPrepImprovedMs:median(improved.map(r=>r.prepMs)),
    coldParityActions:exact.filter(r=>r.cold==='EXACT').reduce((s,r)=>s+r.actions,0),
    disagreements:rs.filter(r=>(r.cold==='EXACT')!==!!r.qHash).map(r=>[r.seed,r.cold,r.final]),
    windows:Object.fromEntries(cfg.windows.map(w=>[w,describe(rs.filter(r=>r.outcomes[w]==='EXACT'))]))};
  console.log(JSON.stringify(payload,null,2));
}
