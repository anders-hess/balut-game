import {choose} from './opportunity-policy.mjs';
import {readFileSync} from 'node:fs';
const model=JSON.parse(readFileSync(new URL('./opportunity-weights.json',import.meta.url)));
import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {fairRollStream,applyReroll} from './paired-benchmark.mjs';
import {applyScore,actionId} from './rollout-screen.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {frozen} from './paired-card-value.mjs';
import {makeDeepSolver} from './deep-paired-benchmark.mjs';
const [native,batch,count='8']=process.argv.slice(2);
assert([1,8].includes(Number(count)));
const solve=makeDeepSolver(native,100000,120000);
for(let i=0;i<Number(count);i++){
 const seed=966001000+i,stream=fairRollStream(seed),{guide}=cachedV1Guide(512);
 const base=p=>frozen(p,guide),memo=new Map();
 function rollout(p,inc){return choose(model,p,inc);}
 function run(arm){
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));const changes=[];
  for(const [turn,rolls] of stream.entries()){
   let dice=rolls[0];const t=28-turn;
   for(let j=0;j<3;j++){
    const p={scorecard:card,currentDice:dice,turnsRemaining:t,rollsRemaining:2-j};
    let a=arm==='v1'?guide(p):base(p);
    if(arm!=='v1'&&t<=7){
     const key=JSON.stringify(p);
     if(!memo.has(key)){
      const q=solve(p);assert.equal(q.status,'EXACT');
      const initial=q.actions.find(x=>x.id===actionId(a));assert(initial);
      memo.set(key,q.actions.reduce((b,x)=>x.lower>b.lower?x:b,initial));
     }
     a=memo.get(key);
    }else if(a.type==='SCORE_NOW'&&((t===24&&['opening','both'].includes(arm))||(t===16&&['midgame','both'].includes(arm)))){
     const next=rollout(p,a);if(next.category!==a.category)changes.push([t,a.category,next.category]);a=next;
    }
    if(a.type==='SCORE_NOW'){card=applyScore(card,dice,a);break;}
    assert(j<2);dice=applyReroll(dice,a.held,rolls[j+1]);
   }
  }
  assert(Object.values(card).flat().every(x=>x!==null));
  return {bp:calcTotals(card).totalBig,changes};
 }
 const arms=Object.fromEntries(['v1','v2','opening','midgame','both'].map(a=>[a,run(a)]));
 console.log(JSON.stringify({seed,arms}));
}
