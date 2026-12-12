import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {reachFirstRoll} from './eight-turn-expectation.mjs';
import {exactImpactVsV1,nativeImpactVsV1,renderImpactVsV1Danish} from './exact-impact-vs-v1.mjs';
import {precomputeExactImpact} from './pre-roll-exact-impact.mjs';
import {summarize} from './paired-benchmark.mjs';

const cfg={n:48,seed:4259311000,turns:10,caps:[50000,250000],timeoutMs:60000};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const kind=id=>id.startsWith('hold:')?'hold':id.endsWith(':0')?'scratch':'score';
const [mode,...args]=process.argv.slice(2);
if(mode==='measure'){
  const [binary,start,end]=args;
  const {guide}=cachedV1Guide();
  for(let i=Number(start);i<Number(end);i++){
    const seed=cfg.seed+i;
    const p=reachFirstRoll(seed,guide,cfg.turns,i%12===0);
    const runs={};
    const ordered=i%2?[...cfg.caps].reverse():cfg.caps;
    for(const cap of ordered){
      const startMs=performance.now();
      const report=nativeImpactVsV1(binary,p,{cap,timeoutMs:cfg.timeoutMs});
      const ms=Math.round(performance.now()-startMs);
      const rendered=renderImpactVsV1Danish(report);
      const base={v1:report.v1ActionId,chosen:report.recommendedId,ms};
      if(report.method==='unavailable'){
        assert.equal(report.recommendedId,report.v1ActionId);
        assert(!('rows' in report)&&!rendered.includes('Forskel fra v1'));
        runs[cap]={...base,status:report.reason};continue;
      }
      const top=report.rows.find(row=>row.id===report.recommendedId).deltaVsV1BP;
      assert(BigInt(top.numerator)>=0n);
      assert.equal(top.denominator,String(7776n**29n));
      assert.equal(top.numerator==='0',report.recommendedId===report.v1ActionId);
      assert.match(rendered,/Forskel fra v1/);
      const counts=Object.fromEntries(['hold','score','scratch'].map(k=>[k,report.rows.filter(a=>kind(a.id)===k).length]));
      runs[cap]={...base,status:'EXACT',n:top.numerator,checked:counts,qHash:hash(report.rows)};
    }
    const [small,large]=cfg.caps.map(cap=>runs[cap]);
    assert.equal(small.v1,large.v1);
    if(small.status===large.status&&small.status==='EXACT')assert.equal(small.qHash,large.qHash);
    console.log(JSON.stringify({seed,dice:p.currentDice,runs}));
  }
}else if(mode==='audit'){
  const [binary,rowsFile]=args;
  const rs=readFileSync(rowsFile,'utf8').trim().split('\n').map(JSON.parse);
  const {guide}=cachedV1Guide();
  const cap=cfg.caps.at(-1), checked=[];
  // Sample the first solved root of each seed block, not the largest gains.
  for(let block=0;block<cfg.n;block+=8){
    const row=rs.find(r=>r.seed>=cfg.seed+block&&r.seed<cfg.seed+block+8&&r.runs[cap].status==='EXACT');
    if(!row)continue;
    const p=reachFirstRoll(row.seed,guide,cfg.turns,true);
    const prepared=precomputeExactImpact(binary,p.scorecard,cap,cfg.timeoutMs);
    assert.equal(prepared.status,'SOLVED_INTEGER');
    const report=exactImpactVsV1(p,position=>({...prepared.values(position),status:'SOLVED_INTEGER'}));
    assert.equal(hash(report.rows),row.runs[cap].qHash);
    checked.push({seed:row.seed,actions:report.rows.length});
  }
  console.log(JSON.stringify({checked,actions:checked.reduce((s,x)=>s+x.actions,0)},null,2));
}else{
  assert.equal(mode,'report');
  const rs=readFileSync(args[0],'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(rs.length,cfg.n);rs.forEach((r,i)=>assert.equal(r.seed,cfg.seed+i));
  const pct=(rows,p)=>[...rows].sort((a,b)=>a-b)[Math.ceil(rows.length*p)-1]??null;
  const bp=r=>Number(BigInt(r.n??0))/Number(7776n**29n);
  const buckets=rows=>Object.fromEntries([...new Set(rows)].sort().map(k=>[k,rows.filter(x=>x===k).length]));
  const report={cfg,caps:{}};
  for(const cap of cfg.caps){
    const rows=rs.map(r=>r.runs[cap]),exact=rows.filter(r=>r.status==='EXACT'),strict=exact.filter(r=>r.n!=='0');
    const changed=strict.map(r=>kind(r.v1)+'→'+kind(r.chosen));
    const withSeed=rs.map(r=>({...r.runs[cap],seed:r.seed,dice:r.dice})).sort((a,b)=>bp(b)-bp(a));
    report.caps[cap]={statuses:buckets(rows.map(r=>r.status)),strict:strict.length,
      exactTiedV1:exact.length-strict.length,changed:buckets(changed),
      actionCount:exact.reduce((s,r)=>s+Object.values(r.checked).reduce((a,b)=>a+b),0),
      fallbackFirstMoveGain:summarize(rows.map(bp)),
      solvedOnlyGain:exact.length?summarize(exact.map(bp)):null,
      ms:{attemptP50:pct(rows.map(x=>x.ms),.5),solvedP50:pct(exact.map(x=>x.ms),.5),attemptP90:pct(rows.map(x=>x.ms),.9)},
      best:{...withSeed[0],bp:bp(withSeed[0])}};
  }
  const both=rs.filter(r=>cfg.caps.every(cap=>r.runs[cap].status==='EXACT'));
  assert(both.every(r=>r.runs[cfg.caps[0]].qHash===r.runs[cfg.caps[1]].qHash));
  report.crossBudgetParity=both.length;
  console.log(JSON.stringify(report,null,2));
}
