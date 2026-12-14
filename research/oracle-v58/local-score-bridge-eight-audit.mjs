import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
const seedBase=923701000,n=32,tail=7;
const {guide}=cachedV1Guide(512);
function find(seed){
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const stream=fairRollStream(seed);
  for(let turn=0;turn<=20;turn++){
    let currentDice=stream[turn][0];
    for(let n=0;n<3;n++){
      const p={scorecard,currentDice,rollsRemaining:2-n,turnsRemaining:28-turn},a=guide(p);
      if(a.type==='SCORE_NOW'){
        if(p.turnsRemaining===8){
          const c=choose(p,a,0,1),b=actionId(c)!==actionId(a)?c:slotOption(p,a,true);
          if(actionId(a)===actionId(b))return null;
          assert(a.smallPoints>0&&b.smallPoints>0);
          const opts=CATEGORIES.map(category=>{
            const x=bpivScoreNow(category,currentDice,scorecard,8);
            return x&&{type:'SCORE_NOW',category,smallPoints:x.smallPoints};
          }).filter(Boolean);
          return {seed,p,opts,a:opts.findIndex(x=>actionId(a)===actionId(x)),b:opts.findIndex(x=>actionId(b)===actionId(x))};
        }
        scorecard=applyScore(scorecard,currentDice,expanded(p,a));
        break;
      }
      assert(n<2);
      currentDice=applyReroll(currentDice,a.held,stream[turn][n+1]);
    }
  }
  return null;
}
const roots=[];
let checked=0;
for(;checked<8192&&roots.length<n;checked++){
 const root=find(seedBase+checked);
 if(root)roots.push(root);
}
assert.equal(roots.length,n);
const cards=roots.flatMap(r=>r.opts.map(x=>applyScore(r.p.scorecard,r.p.currentDice,x)));
const ex=boundaryBatchValues(process.argv[2],cards,tail,{mode:'shared',cap:100000});
const cold=boundaryBatchValues(process.argv[2],cards.slice(0,2),tail,{mode:'cold',cap:100000});
assert.equal(ex.denominator,7776n**21n);
assert.deepEqual(ex.numerators.slice(0,2),cold.numerators);
let offset=0;
const bp=x=>Number(x)/Number(ex.denominator);
const rows=roots.map(r=>{
  const q=ex.numerators.slice(offset,offset+r.opts.length); offset+=r.opts.length;
  assert(r.a>=0&&r.b>=0);
  const best=q.reduce((m,v)=>v>m?v:m,q[0]);
  return {...r,delta:bp(q[r.b]-q[r.a]),v1Gap:bp(best-q[r.a]),bridgeGap:bp(best-q[r.b]),values:q.map(String)};
});
assert.equal(offset,cards.length);
console.log(JSON.stringify({seedBase,checked,n,tail,denominator:String(ex.denominator),endpoints:cards.length,
  summary:{delta:summarize(rows.map(r=>r.delta)),v1Gap:summarize(rows.map(r=>r.v1Gap)),bridgeGap:summarize(rows.map(r=>r.bridgeGap)),
    better:rows.filter(r=>r.delta>0).length,worse:rows.filter(r=>r.delta<0).length,
    v1OptimalScoring:rows.filter(r=>r.v1Gap===0).length,bridgeOptimalScoring:rows.filter(r=>r.bridgeGap===0).length}},null,2).slice(0,-2)+',\n"rows":[\n'+rows.map(x=>JSON.stringify(x)).join(',\n')+'\n]\n}');
