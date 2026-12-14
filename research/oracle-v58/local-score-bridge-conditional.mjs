import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {expanded} from './local-two-roll-zero-risk.mjs';
import {choose} from './local-choice-quota-model.mjs';
import {slotOption} from './local-slot-option.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const origin=926001000,suffixOrigin=926100000,reps=192,tail=7,targetPerTurn=4;
const previous=[925904430,925904290,925901038];
const {guide}=cachedV1Guide(1024);
const next=p=>expanded(p,guide(p));
function find(seed){
  const stream=fairRollStream(seed), out=[];
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let turn=0;turn<28-tail;turn++){
    let currentDice=stream[turn][0];
    const turnsRemaining=28-turn;
    for(let n=0;n<3;n++){
      const p={scorecard,currentDice,rollsRemaining:2-n,turnsRemaining},a=guide(p);
      if(a.type==='SCORE_NOW'){
        let b=expanded(p,a);
        if(turnsRemaining>=8&&turnsRemaining<=11){
          const c=choose(p,a,0,1);
          b=actionId(c)!==actionId(a)?c:slotOption(p,a,true);
          if(actionId(a)!==actionId(b)){
            assert(a.smallPoints>0&&b.smallPoints>0);
            out.push({seed,p,a,b});
          }
        }
        scorecard=applyScore(scorecard,currentDice,b);
        break;
      }
      assert(n<2);
      currentDice=applyReroll(currentDice,a.held,stream[turn][n+1]);
    }
  }
  return out;
}
const old=previous.flatMap(find);
assert.deepEqual(old.map(x=>[x.seed,x.p.turnsRemaining,actionId(x.a),actionId(x.b)]),[
  [925904430,9,'score:sixes:12','score:choice:24'],
  [925904430,8,'score:sixes:12','score:choice:25'],
  [925904290,10,'score:fives:10','score:choice:23'],
  [925901038,11,'score:sixes:12','score:fours:4']
]);
const fresh=[],count={8:0,9:0,10:0,11:0};
let seen=0;
for(;seen<4096&&fresh.length<4*targetPerTurn;seen++){
  const changes=find(origin+seen);
  const c=changes.find(r=>count[r.p.turnsRemaining]<targetPerTurn);
  if(c){fresh.push(c);count[c.p.turnsRemaining]++;}
}
assert.deepEqual(Object.values(count),Array(4).fill(targetPerTurn));
const positions=[...old,...fresh];
const key=card=>{
 const {categoryTotals,totalSmall}=calcTotals(card);
 return [...CATEGORIES.map(c=>card[c].filter(v=>v===null).length),
  ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
  ...['straight','fullHouse','balut'].map(c=>card[c].filter(v=>v>0).length),totalSmall].join(',');
};
const cards=new Map();
function intern(card){
  const k=key(card);
  if(!cards.has(k))cards.set(k,{index:cards.size,card});
  return cards.get(k).index;
}
const queries=positions.map((r,j)=>{
  const length=r.p.turnsRemaining===8?1:reps;
  return Array.from({length},(_,i)=>{
    const rolls=fairRollStream(suffixOrigin+j*1024+i);
    return [r.a,r.b].map(a=>intern(suffixBoundary(r.p,a,rolls,tail,next)));
  });
});
const input=[...cards.values()].map(x=>x.card);
const scores=[],den=7776n**21n;
let coldCount=0;
for(let i=0;i<input.length;i+=320){
  const s=input.slice(i,i+320);
  const f=boundaryBatchValues(process.argv[2],s,tail,{mode:'shared',cap:100000,timeout:180000});
  const c=boundaryBatchValues(process.argv[2],s.slice(0,2),tail,{mode:'cold',cap:100000});
  assert.equal(f.denominator,den);
  assert.deepEqual(f.numerators.slice(0,2),c.numerators);
  scores.push(...f.numerators);coldCount+=c.numerators.length;
}
const diff=(a,b)=>Number(scores[b]-scores[a])/Number(den);
const rows=positions.map((r,j)=>{
  const v=queries[j].map(([a,b])=>diff(a,b));
  return {seed:r.seed,turn:r.p.turnsRemaining,pool:j<old.length?'selected-loss':'fresh',
    from:actionId(r.a),to:actionId(r.b),position:r.p,paths:v.length,
    ...(v.length===1?{exact:v[0],exactNumerators:queries[j][0].map(i=>String(scores[i]))}:{
      estimate:summarize(v),firstHalf:summarize(v.slice(0,reps/2)).mean,secondHalf:summarize(v.slice(reps/2)).mean})};
});
const summary=Object.fromEntries([8,9,10,11].map(t=>{
  const g=rows.filter(r=>r.pool==='fresh'&&r.turn===t),v=g.map(r=>r.exact??r.estimate.mean);
  return [t,{conditionalPositionMeans:v,rootSummary:summarize(v)}];
}));
console.log(JSON.stringify({origin,suffixOrigin,reps,seen,count,endpoints:input.length,coldCount,tail,den:String(den),summary,rows},null,2));
