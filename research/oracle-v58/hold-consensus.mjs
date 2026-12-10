import assert from 'node:assert/strict';
import {collectHoldLabels} from './hold-label-sampling.mjs';
import {summarize} from './paired-benchmark.mjs';

function averages(panel) {
  return panel[0].map((_,i)=>panel.reduce((s,row)=>s+row[i],0)/panel.length);
}
function select(scores,base) {
  return scores.reduce((best,v,i)=>v>scores[best]?i:best,base);
}
function decide(panelA,panelB,base) {
  const a=select(averages(panelA),base), b=select(averages(panelB),base);
  return {a,b,consensus:a===b?a:base,pool:select(averages([...panelA,...panelB]),base)};
}
assert.deepEqual(decide([[0,3]],[[0,-1]],0),{a:1,b:0,consensus:0,pool:1});
assert.deepEqual(decide([[0,3]],[[0,1]],0),{a:1,b:1,consensus:1,pool:1});
assert.deepEqual(decide([[0,0]],[[0,0]],1),{a:1,b:1,consensus:1,pool:1});
const rootBase=3830000000, continuationBase=3831000000, rows=[];
let tried=0;
while(rows.length<48) {
  const i=tried++;
  assert(i<1000);
  const root=collectHoldLabels(process.argv[2],rootBase+i,continuationBase+32*i,24);
  if(!root) continue;
  const {samples,baseline,holds,rootSeed}=root;
  const {a,b,consensus,pool}=decide(samples.slice(0,4),samples.slice(4,8),baseline);
  const h=averages(samples.slice(8));
  assert.equal(h[baseline],0);
  rows.push({rootSeed,v1:holds[baseline],a:holds[a],b:holds[b],consensus:holds[consensus],
    pool:holds[pool],consensusGain:h[consensus],poolGain:h[pool]});
}
function report(rule) {
  const gains=rows.map(r=>r[rule+'Gain']);
  return {switches:rows.filter(r=>r[rule]!==r.v1).length,wins:gains.filter(x=>x>0).length,
    losses:gains.filter(x=>x<0).length,...summarize(gains)};
}
console.log(JSON.stringify({rootBase,continuationBase,tried,qualified:rows.length,
  consensus:report('consensus'),pool:report('pool'),
  paired:summarize(rows.map(r=>r.consensusGain-r.poolGain)),rows},null,2));
