import assert from 'node:assert/strict';
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {readFileSync} from 'node:fs';
import {predict} from './afterstate-score-model.mjs';
import {mix,frozen,cardFeatures} from './paired-card-value.mjs';

const cfg={prefixBase:939001000,suffixBase:939101000,paths:16,tail:7,workers:2,prefixes:192,perPhase:4};
const phase=t=>t>=22?'opening':'midgame';
const phases=['opening','midgame'],faces=[1,2,3,4,5,6];
const avg=x=>x.reduce((s,v)=>s+v,0)/x.length;
const model=JSON.parse(readFileSync(new URL('./paired-card-value-results.json',import.meta.url))).models.shared;
function collect(){
 const {guide}=cachedV1Guide(512),pool=[],census={opening:{seen:0,eligible:0,different:0,gated:0},midgame:{seen:0,eligible:0,different:0,gated:0}};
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
     if(options.length>=3){
     counts.eligible++;
     const values=options.map(act=>{
      const v=faces.map(face=>{
       const dice=act.held?applyReroll(currentDice,act.held,Array(5).fill(face)):currentDice;
       const sc=act.held?frozen({...p,currentDice:dice,rollsRemaining:0},guide):act;
       const card=applyScore(scorecard,dice,sc),q=predict(model,cardFeatures(card));
       return q;
      });
      return avg(v);
     });
     const base=options.findIndex(x=>actionId(x)===actionId(a));assert(base>=0);
     const top=values.reduce((idx,v,j)=>v>values[idx]+1e-10?j:idx,base);
     const gated=values[top]-values[base]>=.05?top:base;
     counts.different+=Number(top!==base);counts.gated+=Number(gated!==base);
     if(top!==base)pool.push({p,seed,phase:h,actions:options,base,top,gated,values,field:stop.category,
      pattern:[...currentDice].sort().join(''),rank:mix(seed^Math.imul(turnsRemaining,0x26544357))});
     }
    }
    if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,a);break;}
    currentDice=applyReroll(currentDice,a.held,seq[t][j+1]);
   }
  }
 }
 const roots=[];
 for(const h of phases){
  const used=new Set(),fields=new Set(),patterns=new Set();
  for(let j=0;j<cfg.perPhase;j++){
   const group=pool.filter(r=>r.phase===h&&!used.has(r.seed));
   const diversity=r=>Number(!fields.has(r.field))+Number(!patterns.has(r.pattern));
   group.sort((a,b)=>diversity(b)-diversity(a)||a.rank-b.rank);
   if(!group.length)break;
   const r=group[0];used.add(r.seed);fields.add(r.field);patterns.add(r.pattern);roots.push({...r,i:roots.length});
  }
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
   const paths=sequences.map(row=>r.actions.map((_,a)=>
     Number(faces.reduce((n,_,k)=>n+ns[row[branches[a][k]]]-ns[row[branches[r.base][k]]],0n))/Number(den*6n)));
   return {...r,paths,means:r.actions.map((_,k)=>summarize(paths.map(v=>v[k]))),cards:cards.length};

 });
}
if(!isMainThread)parentPort.postMessage(audit(workerData.bin,workerData.roots));
else {
 const {roots,census}=collect();
 console.error(JSON.stringify({census,roots:roots.map(r=>[r.seed,r.base,r.top,r.gated,r.values])}));
 const blocks=await Promise.all([0,1].map(k=>new Promise((ok,fail)=>{
  const w=new Worker(new URL(import.meta.url),{workerData:{bin:process.argv[2],roots:roots.filter(r=>r.i%2===k)}});
  w.once('message',ok);w.once('error',fail);
 })));
 const rows=blocks.flat().sort((a,b)=>a.i-b.i);
 console.log(JSON.stringify({cfg,census,rows}));
}
