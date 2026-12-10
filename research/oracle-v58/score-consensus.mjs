import assert from 'node:assert/strict';
import {calcTotals} from '../../src/logic/scoring.js';
import {stop,root,options,panel} from './causal-score-panels.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {fairRollStream,summarize} from './paired-benchmark.mjs';
import {applyScore} from './rollout-screen.mjs';
import {prefix} from './five-turn-scoring-prefix.mjs';

const binary=process.argv[2], D=7776n**12n;
function decisions(a,b,base,unit) {
  function pick(sums,n) {
    const i=sums.reduce((winner,v,j)=>v>sums[winner]?j:winner,base);
    return 4n*(sums[i]-sums[base])>=BigInt(n)*unit?i:base;
  }
  const x=pick(a,8),y=pick(b,8);
  const pool=pick(a.map((v,i)=>v+b[i]),16);
  return {consensus:x===y?x:base,pool,panelAgreement:x===y};
}
assert.equal(decisions([0n,2n],[0n,2n],0,1n).consensus,1);
assert.deepEqual(decisions([0n,4n],[0n,1n],0,1n),{consensus:0,pool:1,panelAgreement:false});
function collect(first,n,streamBase,late) {
  const rows=[];
  for(let i=0;i<n;i++) {
    const {guide}=cachedV1Guide(256),seed=first+i,start=streamBase+64*i;
    let base,a,b,truth,best,eligible=true;
    if(late) {
      const {p,a:v1}=prefix(seed,guide),acts=options(p.scorecard,p.currentDice);
      const pos=acts.filter(x=>x.score>0);
      base=pos.findIndex(x=>x.category===v1.category);
      eligible=pos.length>=2&&base>=0;
      const cards=acts.map(x=>applyScore(p.scorecard,p.currentDice,x));
      const simulate=offset=>pos.map(x=>{
        let sum=0n;
        for(let j=0;j<8;j++) {
          const stream=fairRollStream(start+offset+j);
          let card=applyScore(p.scorecard,p.currentDice,x);
          for(let t=4;t>0;t--) {
            const {dice,a}=stop(card,t,stream[28-t],guide);
            card=applyScore(card,dice,a);
          }
          sum+=BigInt(calcTotals(card).totalBig);
        }
        return sum;
      });
      if(eligible) {a=simulate(0);b=simulate(8);}
      const q=boundaryBatchValues(binary,cards,4).numerators;
      best=q.reduce((m,v)=>m>v?m:v);
      truth=eligible?pos.map(x=>q[acts.indexOf(x)]):[q[acts.findIndex(x=>x.category===v1.category)]];
    } else {
      const r=root(seed,guide);
      eligible=!!r;
      if(r) {
        base=r.base;
        const values=(offset,count)=>panel(binary,r,start+offset,count,guide).sums.map(x=>x.strong);
        a=values(0,8); b=values(8,8);
        truth=values(16,24);
      }
    }
    if(!eligible) base=0;
    const picks=eligible?decisions(a,b,base,late?1n:D):{pool:base,consensus:base,panelAgreement:null};
    const row={seed,eligible,agreement:picks.panelAgreement};
    for(const k of ['consensus','pool','v1']) {
      const j=k==='v1'?base:picks[k];
      row[k]={changed:j!==base,gain:eligible?Number(truth[j]-truth[base])/Number(late?D:24n*D):0};
      if(late) row[k].regret=Number(best-truth[j])/Number(D);
    }
    rows.push(row);
  }
  const out={first,n,eligible:rows.filter(r=>r.eligible).length,
    panelDisagreements:rows.filter(r=>r.agreement===false).length};
  for(const k of ['consensus','pool','v1']) {
    const values=rows.map(r=>r[k]),x=values.map(v=>v.gain);
    const switched=values.filter(v=>v.changed);
    out[k]={switches:switched.length,wins:x.filter(v=>v>0).length,losses:x.filter(v=>v<0).length,
      positiveSum:x.reduce((s,v)=>s+Math.max(v,0),0),negativeSum:x.reduce((s,v)=>s+Math.min(v,0),0),
      switchedMean:switched.length?summarize(switched.map(v=>v.gain)).mean:null,...summarize(x)};
    if(late) {
      out[k].exactBest=values.filter(v=>v.regret===0).length;
      out[k].regret=summarize(values.map(v=>v.regret)).mean;
    }
  }
  out.paired=summarize(rows.map(r=>r.consensus.gain-r.pool.gain));
  return out;
}
console.log(JSON.stringify({development:collect(3900000000,16,3910000000,false),
  blind:collect(3901000000,160,3911000000,false),exact:collect(3902000000,256,3912000000,true)},null,2));
