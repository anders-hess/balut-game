import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {price} from './last-roll-routes.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {frozen} from './paired-card-value.mjs';
import {applyScore,actionId} from './rollout-screen.mjs';
import {applyReroll,fairRollStream} from './paired-benchmark.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
const {guide}=cachedV1Guide(512);
const [binary,from='0',count='1024']=process.argv.slice(2);
const start=Number(from),end=start+Number(count),den=7776n**21n;
assert(Number.isInteger(start)&&Number.isInteger(end)&&0<=start&&start<end&&end<=1024);
function simulate(stream,arm,cache){
 let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
 const eligible=[0,0],changes=[0,0];
 for(let t=0;t<21;t++){
  let dice=stream[t][0];
  for(let j=0;j<3;j++){
   const p={scorecard:card,currentDice:dice,turnsRemaining:28-t,rollsRemaining:2-j};
   const a=frozen(p,guide);let chosen=a;
   if(t>=1&&t<=16&&j===1){
    const phase=Number(t>6),v1=guide(p);
    if((arm&(1<<phase))&&(v1.type==='SCORE_NOW'||v1.held.length===4)){
     eligible[phase]++;
     const key=JSON.stringify([card,dice]);
     if(!cache.has(key)){
      const s=price(p,v1);
      cache.set(key,s.base===s.chosen?null:s.opts[s.chosen]);
     }
     chosen=cache.get(key)??a;
     if(actionId(chosen)!==actionId(a))changes[phase]++;
    }
   }
   if(chosen.type==='SCORE_NOW'){card=applyScore(card,dice,chosen);break;}
   assert(j<2);dice=applyReroll(dice,chosen.held,stream[t][j+1]);
  }
 }
 return {card,eligible,changes};
}
for(let offset=start;offset<end;offset+=16){
 const cards=[],index=new Map(),games=[];
 for(let i=offset;i<Math.min(end,offset+16);i++){
  const seed=943301000+i,stream=fairRollStream(seed),cache=new Map();
  const arms=[0,1,2,3].map(mask=>{
   const {card,...stats}=simulate(stream,mask,cache),key=JSON.stringify(card);
   if(!index.has(key)){index.set(key,cards.length);cards.push(card);}
   return {...stats,id:index.get(key)};
  });
  for(const a of arms)if(!a.changes.some(Boolean))assert.equal(a.id,arms[0].id);
  games.push({seed,arms});
 }
 const b=boundaryBatchValues(binary,cards,7);assert.equal(b.denominator,den);
 assert.equal(b.numerators[0],boundaryBatchValues(binary,[cards[0]],7,{mode:'cold'}).numerators[0]);
 for(const {seed,arms} of games){
  console.log(JSON.stringify({seed,arms:arms.map(({id,...stats})=>({...stats,n:b.numerators[id].toString()}))}));
 }
}
