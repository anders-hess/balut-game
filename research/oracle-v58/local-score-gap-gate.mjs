import assert from 'node:assert/strict';
import {summarize} from './paired-benchmark.mjs';

// Rounded up from one-sided Student t at (1-.05/6) for df n-1.
// Bonferroni within this one board; iid/normal-gap assumptions still apply.
export const critical={8:3.128,16:2.694,32:2.531};
export const floor=.02;
export function lowerBound(samples,n){
  assert(critical[n]&&samples.length>=n);
  const prefix=samples.slice(0,n);
  if(prefix.every(y=>y===prefix[0]))return null;
  const x=summarize(prefix);
  const se=x.approx95?(x.approx95[1]-x.mean)/1.96:0;
  // With zero sampled variance we cannot certify that rare outcomes do
  // not exist. Constant comparisons are deliberately not admitted.
  return se>0?x.mean-critical[n]*se:null;
}
export function rankScoreGaps(samples,base,n){
  assert(samples.length<=7&&samples.length>1&&samples[base].every(d=>d===0));
  const lowers=samples.map((s,i)=>i===base?0:lowerBound(s,n));
  const positive=lowers.map((x,i)=>({x,i})).filter(({x,i})=>i!==base&&x!==null&&x>floor);
  positive.sort((a,b)=>b.x-a.x||a.i-b.i);
  const pick=positive[0]?.i??base;
  const naive=samples.reduce((best,s,i)=>summarize(s.slice(0,n)).mean>summarize(samples[best].slice(0,n)).mean?i:best,base);
  return {pick,lowers,naive};
}
