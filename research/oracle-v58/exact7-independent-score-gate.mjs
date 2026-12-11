import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {recommend} from '../../src/logic/oracle/index.js';
import {fairRollStream} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {options,stop} from './causal-score-panels.mjs';
import {pooledPick} from './pooled-score-pick.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const [binary,startText,endText]=process.argv.slice(2);
const start=Number(startText),end=Number(endText),N=64;
assert(Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&start<end&&end<=N);
const BLOCK={root:4258851000,propose:4237861000,confirm:4237871000,evaluate:4237881000};
const C=16,E=24,D=7776n**21n;
const {guide}=cachedV1Guide(512);
function firstRoot(seed) {
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const stream=fairRollStream(seed);
  for(let t=28;t>=15;--t) {
    let rollsRemaining;
    const {dice,a}=stop(card,t,stream[28-t],p=>{rollsRemaining=p.rollsRemaining;return guide(p);});
    if(t<=18&&a.smallPoints>0) {
      const positive=options(card,dice).filter(x=>x.score>0);
      if(positive.length>=2) return {p:{turnsRemaining:t,scorecard:card,currentDice:dice,rollsRemaining},a,positive};
    }
    card=applyScore(card,dice,a);
  }
  return null;
}
function pairedPanel(p,a,b,seed,count,coldFirst=false) {
  const values=[];
  for(let j=0;j<count;++j) {
    const stream=fairRollStream(seed+j);
    const cards=[a,b].map(x=>suffixBoundary(p,x,stream,7,guide));
    const q=boundaryBatchValues(binary,cards,7,{cap:100000,timeout:120000});
    assert.equal(q.denominator,D);
    if(j===0&&coldFirst) assert.deepEqual(boundaryBatchValues(binary,cards,7,{mode:'cold',cap:100000,timeout:120000}),q);
    values.push(q.numerators[1]-q.numerators[0]);
  }
  return {sum:String(values.reduce((acc,x)=>acc+x,0n)),pos:values.filter(x=>x>0n).length,neg:values.filter(x=>x<0n).length};
}
for(let i=start;i<end;++i) {
  const seed=BLOCK.root+i, r=firstRoot(seed);
  if(!r) {console.log(JSON.stringify({seed,eligible:false}));continue;}
  const {p,a,positive}=r, t=p.turnsRemaining;
  if(i<8) {
    assert.equal(actionId(recommend(p).actions[0]),actionId(a));
  }
  const b=pooledPick(binary,positive,a,p.scorecard,p.currentDice,t,BLOCK.propose+32*i,guide);
  const base=actionId(a),candidate=actionId(b);
  if(candidate===base) {console.log(JSON.stringify({seed,eligible:true,t,base,candidate}));continue;}
  const check=pairedPanel(p,a,b,BLOCK.confirm+32*i,C,true);
  const evalPanel=pairedPanel(p,a,b,BLOCK.evaluate+32*i,E,true);
  const accept=BigInt(check.sum)>0n;
  console.log(JSON.stringify({seed,eligible:true,t,base,candidate,accept,check,evalPanel}));
}
