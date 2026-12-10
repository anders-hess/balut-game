import assert from 'node:assert/strict';
import {calcTotals} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {fairRollStream,summarize} from './paired-benchmark.mjs';
import {applyScore} from './rollout-screen.mjs';
import {prefix} from './five-turn-scoring-prefix.mjs';

const binary=process.argv[2], D=7776n**12n;
import {stop,root,options,panel} from './causal-score-panels.mjs';
const policies=['v1','strong'];
const choose=(values,base)=>values.reduce((i,v,j)=>v>values[i]?j:i,base);
function suite(first,n,continuations) {
  const rows=[];
  let upgrades=0;
  for(let i=0;i<n;i++) {
    const {guide}=cachedV1Guide(256),r=root(first+i,guide);
    if(!r) continue;
    assert(r.base>=0);
    const start=continuations+32*i;
    const pick=panel(binary,r,start,8,guide);
    const selected=policies.map(k=>choose(pick.sums.map(s=>s[k]),r.base));
    const test=panel(binary,r,start+8,16,guide);
    upgrades+=test.upgrades;
    function gain(index,k) {return Number(test.sums[index][k]-test.sums[r.base][k])/Number(16n*D);}
    rows.push({changed:selected.map(i=>i!==r.base),
      matched:selected.map((idx,j)=>gain(idx,policies[j])),
      common:selected.map(idx=>gain(idx,'strong'))});
  }
  function stats(j) {
    const x=rows.map(r=>r.matched[j]);
    return {changed:rows.filter(r=>r.changed[j]).length,wins:x.filter(v=>v>0).length,
      losses:x.filter(v=>v<0).length,...summarize(x),meanPerScreened:x.reduce((a,b)=>a+b,0)/n};
  }
  return {first,screened:n,eligible:rows.length,strictLateUpgradesAcrossEvaluatedPaths:upgrades,
    v1Continuation:stats(0),strongContinuation:stats(1),
    selectorsUnderCommonStrong:summarize(rows.map(r=>r.common[1]-r.common[0]))};
}
function five() {
  const rows=[];
  for(let i=0;i<64;i++) {
    const {guide}=cachedV1Guide(128),{p,a}=prefix(3883000000+i,guide);
    const acts=options(p.scorecard,p.currentDice),base=acts.findIndex(x=>x.category===a.category);
    const pos=acts.flatMap((x,k)=>x.score>0?[k]:[]);
    if(!pos.includes(base)||pos.length<2) continue;
    const cards=acts.map(x=>applyScore(p.scorecard,p.currentDice,x)), estimates=acts.map(()=>-Infinity);
    for(const k of pos) {
      estimates[k]=0;
      for(let j=0;j<8;j++) {
        const stream=fairRollStream(3893000000+32*i+j);
        let card=cards[k];
        for(let t=4;t>0;t--) {
          const {dice,a}=stop(card,t,stream[28-t],guide);
          card=applyScore(card,dice,a);
        }
        estimates[k]+=calcTotals(card).totalBig;
      }
    }
    const selected=choose(estimates,base),q=boundaryBatchValues(binary,cards,4).numerators;
    const best=q.reduce((a,b)=>a>b?a:b);
    rows.push({changed:selected!==base,best:q[selected]===best,bestPositive:q[selected]===pos.reduce((v,k)=>q[k]>v?q[k]:v,q[base]),
      gain:Number(q[selected]-q[base])/Number(D),regret:Number(best-q[selected])/Number(D)});
  }
  return {first:3883000000,screened:64,eligible:rows.length,changed:rows.filter(r=>r.changed).length,
    exactBest:rows.filter(r=>r.best).length,exactBestPositive:rows.filter(r=>r.bestPositive).length,
    falsePositive:rows.filter(r=>r.changed&&r.gain<0).length,meanRegret:summarize(rows.map(r=>r.regret)).mean,
    gain:summarize(rows.map(r=>r.gain))};
}
console.log(JSON.stringify({development:suite(3880000000,12,3890000000),
  selection:suite(3881000000,16,3891000000),holdout:suite(3882000000,48,3892000000),five:five()},null,2));
