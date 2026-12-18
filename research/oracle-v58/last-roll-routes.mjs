import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {applyReroll,fairRollStream} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {mix,frozen} from './paired-card-value.mjs';
const {guide}=cachedV1Guide(512),play=p=>frozen(p,guide);
import {readFileSync} from 'node:fs';
import {predict} from './afterstate-score-model.mjs';
import {cardFeatures} from './paired-card-value.mjs';
const model=JSON.parse(readFileSync(new URL('./paired-card-value-results.json',import.meta.url))).models.shared;
const cfg={games:512,prefix:943001000,screen:943101000,control:943201000,small:8,large:24};
export function price(p,base){
 const stop=play({...p,rollsRemaining:0});
 const options=[stop,...uniqueSubsets(p.currentDice).filter(h=>h.length===4).map(held=>({type:'REROLL',held}))];
 const ref=base.type==='SCORE_NOW'?0:options.findIndex(a=>actionId(a)===actionId(base));
 assert(ref>=0);
 const moves=[],byScore=new Map(),values=[];
 function successor(dice){
  const at={...p,currentDice:dice,rollsRemaining:0},score=play(at),key=actionId(score);
  if(!byScore.has(key)){
   byScore.set(key,moves.length); moves.push({at,score});
   values.push(predict(model,cardFeatures(applyScore(p.scorecard,dice,score))));
  }
  return byScore.get(key);
 }
 const weights=options.map(a=>{
  const w=new Map();
  for(let f=1;f<=6;f++){
   const j=successor(a.held?applyReroll(p.currentDice,a.held,Array(5).fill(f)):p.currentDice);
   w.set(j,(w.get(j)??0)+1296);
  }
  assert.equal([...w.values()].reduce((a,b)=>a+b),7776);
  return [...w];
 });
 const estimates=weights.map(w=>w.reduce((v,[j,n])=>v+values[j]*n/7776,0));
 const chosen=estimates.reduce((best,v,j)=>v>estimates[best]+1e-10?j:best,ref);
 return {opts:options,base:ref,chosen,estimates,moves,weights,route:stop.category};
}
export function evaluate(bin,s,indices,seed,n){
 const used=[...new Set(indices.flatMap(i=>s.weights[i].map(([j])=>j)))];
 const cards=[],keys=new Map(),paths=[];
 for(let k=0;k<n;k++){
  const seq=fairRollStream(seed+k),row=[];
  for(const j of used){
   const {at,score}=s.moves[j],card=suffixBoundary(at,score,seq,7,play),key=JSON.stringify(card);
   if(!keys.has(key)){keys.set(key,cards.length);cards.push(card);}
   row[j]=keys.get(key);
  }paths.push(row);
 }
 const nums=[],den=7776n**21n;
 for(let j=0;j<cards.length;j+=64){
  const b=boundaryBatchValues(bin,cards.slice(j,j+64),7,{mode:'shared',cap:100000});assert.equal(b.denominator,den);
  if(j===0)assert.equal(boundaryBatchValues(bin,[cards[0]],7,{mode:'cold',cap:100000}).numerators[0],b.numerators[0]);
  nums.push(...b.numerators);
 }
 return paths.map(row=>{
  const values=indices.map(i=>s.weights[i].reduce((v,[j,w])=>v+BigInt(w)*nums[row[j]],0n));
  const ref=values[indices.indexOf(s.base)];return values.map(v=>Number(v-ref)/Number(den*7776n));
 });
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)run();
export function selectRoutes(cfg,collect){
const counts={},groups={},ids=new Set(),rows=[];
for(let i=0;i<cfg.games;i++){
 const seed=cfg.prefix+i,seq=fairRollStream(seed);
 let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
 for(let t=0;t<=16;t++){
  let currentDice=seq[t][0];
  for(let j=0;j<3;j++){
   const p={currentDice,scorecard,turnsRemaining:28-t,rollsRemaining:2-j},a=play(p);
   if(t>0&&j===1){
    const phase=t<=6?'opening':'midgame',c=counts[phase]??={seen:0,eligible:0,changed:0,byRoute:{}};
    c.seen++;
    const v1=guide(p);
    if(v1.type==='SCORE_NOW'||v1.held.length===4){
     c.eligible++;
     const s=price(p,v1),route=s.route,cat=c.byRoute[route]??={eligible:0,changed:0};cat.eligible++;
     if(s.base!==s.chosen){
      c.changed++;cat.changed++;
      if(collect)collect({phase,route,seed,t,p},s);
      const k=phase+'/'+route;
      (groups[k]??=[]).push({phase,route,seed,t,p,rank:mix(seed^Math.imul(t,0x972d07))});
     }
    }
   }
   if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,a);break;}
   currentDice=applyReroll(currentDice,a.held,seq[t][j+1]);
  }
 }
}
// Select two distinct games in each of the two most frequent routes per phase.
for(const phase of ['opening','midgame']){
 const ks=Object.keys(groups).filter(k=>k.startsWith(phase+'/')).sort((a,b)=>groups[b].length-groups[a].length||a.localeCompare(b));
 for(const k of ks.slice(0,2)){
  let n=0;
  for(const r of groups[k].sort((a,b)=>a.rank-b.rank||a.seed-b.seed)){
   if(ids.has(r.seed))continue;
   ids.add(r.seed);rows.push(r);if(++n===2)break;
  }
 }
}
return {counts,rows};
}
function run(){
const {counts,rows}=selectRoutes(cfg);
if(process.argv[2]==='--plan'){
 console.log(JSON.stringify({cfg,counts,roots:rows.map(r=>{
  const s=price(r.p,guide(r.p));
  return {seed:r.seed,t:r.t,route:r.route,base:actionId(s.opts[s.base]),alt:actionId(s.opts[s.chosen])};
 })}));process.exit(0);
}
if(process.argv[3]==='--first')rows.splice(1);
for(const [i,r] of rows.entries()){
 const s=price(r.p,guide(r.p));assert.notEqual(s.base,s.chosen);
 r.base=actionId(s.opts[s.base]);r.alt=actionId(s.opts[s.chosen]);r.forecast=s.estimates[s.chosen]-s.estimates[s.base];
 for(const [panel,n] of [['screen',cfg.small],['control',cfg.large]]){
  r[panel]=evaluate(process.argv[2],s,[s.base,s.chosen],cfg[panel]+128*i,n).map(x=>x[1]);
 }
}
console.log(JSON.stringify({cfg,counts,rows}));
}
