import assert from 'node:assert/strict';
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads';
import {competition} from './slot-competition.mjs';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {readFileSync} from 'node:fs';
import {predict} from './afterstate-score-model.mjs';
import {mix,frozen,cardFeatures} from './paired-card-value.mjs';

const cfg={prefixBase:938801000,suffixBase:938901000,paths:12,tail:7,workers:2,prefixes:192,perCell:3};
const phase=t=>t>=22?'opening':'midgame';
const phases=['opening','midgame'],faces=[1,2,3,4,5,6];
const avg=x=>x.reduce((s,v)=>s+v,0)/x.length;
const model=JSON.parse(readFileSync(new URL('./paired-card-value-results.json',import.meta.url))).models.shared;
// Soft count of live completion targets, minus the archived pairwise competition proxy.
function flexibility(card){
 let breadth=0;
 for(const cat of CATEGORIES){
  const slots=card[cat],n=slots.filter(x=>x===null).length;
  if(!n)continue;
  const rule=BIG_POINT_RULES[cat];
  if(rule.type==='sum'){
   const gap=rule.threshold-slots.reduce((a,x)=>a+(x??0),0);
   const max={fours:20,fives:25,sixes:30,choice:30}[cat];
   if(gap>0&&gap<=n*max)breadth+=1/(1+Math.exp((gap/n-.65*max)/(.15*max)));
  }else if(rule.type==='filled'&&!slots.includes(0))breadth+=.7**n;
  else if(rule.type==='perBalut')breadth+=1-.95**n;
 }
 return .5*(breadth-competition(card).reduce((a,b)=>a+b,0));
}
function collect(){
 const {guide}=cachedV1Guide(512),pool=[],census={opening:{seen:0,eligible:0,prior:0,flex:0,changed:0,common:0},midgame:{seen:0,eligible:0,prior:0,flex:0,changed:0,common:0}};
 for(let i=0;i<cfg.prefixes;i++){
  const seed=cfg.prefixBase+i,seq=fairRollStream(seed);
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let t=0;t<=16;t++){
   const turnsRemaining=28-t;let currentDice=seq[t][0];
   for(let j=0;j<3;j++){
    const p={scorecard,currentDice,turnsRemaining,rollsRemaining:2-j},a=frozen(p,guide);
    const h=phase(turnsRemaining),counts=census[h];
    if(t>0&&j===1)counts.seen++;
    if(t>0&&j===1&&(a.type==='SCORE_NOW'||a.held.length===4)){
     const stop=frozen({...p,rollsRemaining:0},guide);
     const options=[stop,...uniqueSubsets(currentDice).filter(h=>h.length===4).map(held=>({type:'REROLL',held}))];
     counts.eligible++;
     const values=options.map(act=>{
      const v=faces.map(face=>{
       const dice=act.held?applyReroll(currentDice,act.held,Array(5).fill(face)):currentDice;
       const sc=act.held?frozen({...p,currentDice:dice,rollsRemaining:0},guide):act;
       const card=applyScore(scorecard,dice,sc),q=predict(model,cardFeatures(card));
       return [q,q+flexibility(card)];
      });
      return [0,1].map(k=>avg(v.map(x=>x[k])));
     });
     const base=options.findIndex(x=>actionId(x)===actionId(a));assert(base>=0);
     const [prior,flex]=[0,1].map(k=>{
      const top=values.reduce((idx,v,j)=>v[k]>values[idx][k]+1e-10?j:idx,base);
      return values[top][k]-values[base][k]>=.05?top:base;
     });
     counts.prior+=Number(prior!==base);counts.flex+=Number(flex!==base);counts.changed+=Number(prior!==flex);
     counts.common+=Number(prior===flex&&prior!==base);
     if(prior!==base||flex!==base)pool.push({p,seed,phase:h,actions:[a,options[prior],options[flex]],
      stratum:prior!==flex?'changed':'common',rank:mix(seed^Math.imul(turnsRemaining,0x26544357))});
    }
    if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,a);break;}
    currentDice=applyReroll(currentDice,a.held,seq[t][j+1]);
   }
  }
 }
 const roots=[];
 for(const h of phases)for(const stratum of ['changed','common']){
  const group=pool.filter(r=>r.phase===h&&r.stratum===stratum).sort((a,b)=>a.rank-b.rank);
  for(const r of group.slice(0,cfg.perCell))roots.push({...r,i:roots.length});
 }
 return {roots,census};
}
function audit(bin,roots){
 const {guide}=cachedV1Guide(512),play=p=>frozen(p,guide),den=7776n**BigInt(3*cfg.tail);
 return roots.map(r=>{
   const moves=new Map();
   const branches=r.actions.map(action=>faces.map(face=>{
     const dice=action.type==='SCORE_NOW'?r.p.currentDice:applyReroll(r.p.currentDice,action.held,Array(5).fill(face));
     const at={...r.p,currentDice:dice,rollsRemaining:0},score=action.type==='SCORE_NOW'?action:play(at);
     const key=actionId(score);
     if(!moves.has(key))moves.set(key,{at,score,i:moves.size});
     return moves.get(key).i;
   }));
   const map=new Map(),cards=[],sequences=[];
   for(let j=0;j<cfg.paths;j++){
     const seq=fairRollStream(cfg.suffixBase+r.i*cfg.paths+j);
     const row=[...moves.values()].map(({at,score})=>{
       const c=suffixBoundary(at,score,seq,cfg.tail,play),k=JSON.stringify(c);
       if(!map.has(k)){map.set(k,cards.length);cards.push(c);}
       return map.get(k);
     });
     sequences.push(row);
   }
   const ns=[];for(let j=0;j<cards.length;j+=64){
     const x=boundaryBatchValues(bin,cards.slice(j,j+64),7,{mode:'shared',cap:100000,timeout:180000});
     assert.equal(x.denominator,den);
     if(j===0&&r.i%3===0)assert.equal(x.numerators[0],boundaryBatchValues(bin,cards.slice(0,1),7,{mode:'cold',cap:100000}).numerators[0]);
     ns.push(...x.numerators);
   }
   const paths=sequences.map(row=>[[2,0],[2,1],[1,0]].map(([a,b])=>
     Number(faces.reduce((n,_,k)=>n+ns[row[branches[a][k]]]-ns[row[branches[b][k]]],0n))/Number(den*6n)));
   return {...r,paths,means:[0,1,2].map(k=>summarize(paths.map(v=>v[k]))),cards:cards.length};

 });
}
if(!isMainThread)parentPort.postMessage(audit(workerData.bin,workerData.roots));
else {
 const {roots,census}=collect();
 console.error(JSON.stringify({census,roots:roots.map(r=>[r.seed,r.stratum])}));
 const blocks=await Promise.all([0,1].map(k=>new Promise((ok,fail)=>{
  const w=new Worker(new URL(import.meta.url),{workerData:{bin:process.argv[2],roots:roots.filter(r=>r.i%2===k)}});
  w.once('message',ok);w.once('error',fail);
 })));
 const rows=blocks.flat().sort((a,b)=>a.i-b.i);
 console.log(JSON.stringify({cfg,census,rows}));
}
