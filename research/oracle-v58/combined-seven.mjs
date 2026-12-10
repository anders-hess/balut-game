import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {fairRollStream,summarize} from './paired-benchmark.mjs';
import {applyScore} from './rollout-screen.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {stop,options} from './causal-score-panels.mjs';
import {pickScoring} from './afterstate-score-policy.mjs';
import {pooledPick} from './pooled-score-pick.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

import {audit,pairedEndpoints} from './endpoint-paired.mjs';
const paired=process.env.ORACLE_PAIRED_ENDPOINT==='1';
const first=3940000000,scenario=4020000000,n=64,D=7776n**21n;
assert(first+n<scenario && scenario+64*n<=2**32);
const arms=['v1','opening','middle','both'];
function pair(binary,i) {
  const stream=fairRollStream(first+i),cards=[],indices=[],changes={};
  const memo=new Map();
  for(const arm of arms) {
    const {guide}=cachedV1Guide(256);
    let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    changes[arm]=[];
    for(let t=28;t>7;t--) {
      const {dice,a}=stop(card,t,stream[28-t],guide);
      let choice=a;
      if(a.smallPoints>0 && t>=22&&t<=24 && ['opening','both'].includes(arm)) {
        const proposed=pickScoring({scorecard:card,currentDice:dice},a).choice;
        if(proposed.smallPoints>0) choice=proposed;
      }
      if(a.smallPoints>0 && t>=15&&t<=18 && ['middle','both'].includes(arm)) {
        const positive=options(card,dice).filter(x=>x.score>0);
        if(positive.length>1) {
          const key=JSON.stringify([t,card,dice,a.category]);
          if(!memo.has(key)) memo.set(key,pooledPick(binary,positive,a,card,dice,t,scenario+64*i+16*(18-t),guide));
          choice=memo.get(key);
        }
      }
      if(choice.category!==a.category) {
        assert((choice.smallPoints??choice.score)>0 && a.smallPoints>0);
        changes[arm].push([t,a.category,choice.category]);
      }
      card=applyScore(card,dice,choice);
    }
    let idx=cards.findIndex(x=>JSON.stringify(x)===JSON.stringify(card));
    if(idx<0){idx=cards.length;cards.push(card);}
    indices.push(idx);
  }
  const q=boundaryBatchValues(binary,cards,7);
  assert.equal(q.denominator,D);
  if(i===0) assert.deepEqual(boundaryBatchValues(binary,cards,7,{mode:'cold'}).numerators,q.numerators);
  const nums=indices.map(j=>String(q.numerators[j]));
  arms.forEach((arm,j)=>{if(!changes[arm].length) assert.equal(nums[j],nums[0]);});
  const row={seed:first+i,changes,nums,unique:cards.length};
  return paired?pairedEndpoints(binary,row,cards,indices,stream,i):row;
}
if(process.argv[2]==='--merge') {
  const rows=process.argv.slice(3).flatMap(f=>JSON.parse(readFileSync(f))).sort((a,b)=>a.seed-b.seed);
  assert.deepEqual(rows.map(r=>r.seed),Array.from({length:n},(_,i)=>first+i));
  if(paired) {
    console.log(JSON.stringify(audit(rows)));
  } else {
    const stats={};
    for(const [label,coeff] of Object.entries({opening:[-1,1,0,0],middle:[-1,0,1,0],
      both:[-1,0,0,1],middleGivenOpening:[0,-1,0,1],interaction:[1,-1,-1,1]})) {
      const x=rows.map(r=>Number(r.nums.reduce((s,v,j)=>s+BigInt(coeff[j])*BigInt(v),0n))/Number(D));
      stats[label]={...summarize(x),wins:x.filter(v=>v>0).length,losses:x.filter(v=>v<0).length,
        ties:x.filter(v=>v===0).length,worstSeed:rows[x.indexOf(Math.min(...x))].seed};
    }
    const switches=Object.fromEntries(arms.map(a=>[a,{opening:rows.flatMap(r=>r.changes[a]).filter(([t])=>t>=22).length,
      middle:rows.flatMap(r=>r.changes[a]).filter(([t])=>t<=18).length,changedGames:rows.filter(r=>r.changes[a].length).length}]));
    console.log(JSON.stringify({first,scenario,n,denominator:String(D),stats,switches,rows}));
  }
} else {
  const lo=Number(process.argv[3]),hi=Number(process.argv[4]);
  assert(Number.isInteger(lo)&&Number.isInteger(hi)&&lo>=0&&hi<=n&&lo<hi);
  console.log(JSON.stringify(Array.from({length:hi-lo},(_,j)=>pair(process.argv[2],lo+j))));
}
