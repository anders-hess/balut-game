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

const cfg={prefixBase:938601000,suffixBase:938701000,paths:12,tail:7,workers:2,perCell:3};
const phase=t=>t>=22?'opening':'midgame';
const kinds=['hold','timing'],phases=['opening','midgame'],faces=[1,2,3,4,5,6];
const avg=x=>x.reduce((s,v)=>s+v,0)/x.length;
const variance=x=>{const mu=avg(x);return avg(x.map(v=>(v-mu)**2));};
const model=JSON.parse(readFileSync(new URL('./paired-card-value-results.json',import.meta.url))).models.shared;
function collect(){
 const {guide}=cachedV1Guide(512),pool=[];
 for(let i=0;i<96;i++){
  const seed=cfg.prefixBase+i,seq=fairRollStream(seed);
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let t=0;t<=16;t++){
   const turnsRemaining=28-t;let currentDice=seq[t][0];
   for(let j=0;j<3;j++){
    const p={scorecard,currentDice,turnsRemaining,rollsRemaining:2-j},a=frozen(p,guide);
    if(t>0&&j===1&&(a.type==='SCORE_NOW'||a.held.length===4)){
     const stop=frozen({...p,rollsRemaining:0},guide);
     const options=[stop,...uniqueSubsets(currentDice).filter(h=>h.length===4).map(held=>({type:'REROLL',held}))];
     const values=options.map(act=>avg(faces.map(face=>{
      const dice=act.held?applyReroll(currentDice,act.held,Array(5).fill(face)):currentDice;
      const sc=act.held?frozen({...p,currentDice:dice,rollsRemaining:0},guide):act;
      return predict(model,cardFeatures(applyScore(scorecard,dice,sc)));
     })));
     const base=options.findIndex(x=>actionId(x)===actionId(a));assert(base>=0);
     for(const kind of kinds){
      const candidates=options.map((b,k)=>({b,k,gap:values[k]-values[base]}))
       .filter(x=>x.k!==base&&(x.b.type===a.type?'hold':'timing')===kind)
       .sort((x,y)=>y.gap-x.gap);
      const c=candidates[0];
      if(c&&Math.abs(c.gap)<=.25)pool.push({seed,p,a,b:c.b,gap:c.gap,phase:phase(turnsRemaining),kind,field:stop.category,pattern:[...currentDice].sort().join('')});
     }
    }
    if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,a);break;}
    currentDice=applyReroll(currentDice,a.held,seq[t][j+1]);
   }
  }
 }
 const roots=[],used=new Set(),fields=new Set(),patterns=new Set();
 for(let j=0;j<cfg.perCell;j++)for(const h of phases)for(const kind of kinds){
  const eligible=pool.filter(r=>r.phase===h&&r.kind===kind&&!used.has(r.seed));
  const diversity=r=>Number(!fields.has(r.field))+Number(!patterns.has(r.pattern));
  eligible.sort((a,b)=>diversity(b)-diversity(a)||mix(a.seed+a.p.turnsRemaining)-mix(b.seed+b.p.turnsRemaining));
  assert(eligible.length);const r=eligible[0];used.add(r.seed);fields.add(r.field);patterns.add(r.pattern);roots.push({...r,i:roots.length});
 }
 return roots;
}
function audit(bin,roots){
 const {guide}=cachedV1Guide(512),play=p=>frozen(p,guide),den=7776n**BigInt(3*cfg.tail);
 return roots.map(r=>{
   const moves=new Map();
   const branches=[r.a,r.b].map(action=>faces.map(face=>{
     const dice=action.type==='SCORE_NOW'?r.p.currentDice:applyReroll(r.p.currentDice,action.held,Array(5).fill(face));
     const at={...r.p,currentDice:dice,rollsRemaining:0},score=action.type==='SCORE_NOW'?action:play(at);
     const key=actionId(score);
     if(!moves.has(key))moves.set(key,{at,score,i:moves.size});
     return moves.get(key).i;
   }));
   const map=new Map(),cards=[],facesDrawn=[],sampled=new Set(),sequences=[];
   for(let j=0;j<cfg.paths;j++){
     const seq=fairRollStream(cfg.suffixBase+r.i*cfg.paths+j);
     const draw=seq[28-r.p.turnsRemaining][2][0]-1;assert(draw>=0&&draw<6);
     facesDrawn.push(draw);
     const row=[...moves.values()].map(({at,score})=>{
       const c=suffixBoundary(at,score,seq,cfg.tail,play),k=JSON.stringify(c);
       if(!map.has(k)){map.set(k,cards.length);cards.push(c);}
       return map.get(k);
     });
     sequences.push(row);
     for(const side of branches)sampled.add(row[side[draw]]);
   }
   const ns=[];for(let j=0;j<cards.length;j+=64){
     const x=boundaryBatchValues(bin,cards.slice(j,j+64),7,{mode:'shared',cap:100000,timeout:180000});
     assert.equal(x.denominator,den);
     if(j===0&&r.i%3===0)assert.equal(x.numerators[0],boundaryBatchValues(bin,cards.slice(0,1),7,{mode:'cold',cap:100000}).numerators[0]);
     ns.push(...x.numerators);
   }
   const mat=sequences.map(row=>faces.map((_,k)=>Number(ns[row[branches[1][k]]]-ns[row[branches[0][k]]])/Number(den)));
   return {...r,mat,facesDrawn,endpointCosts:{enum:cards.length,sampled:sampled.size},afterScoreMoves:moves.size};
 });
}
if(!isMainThread)parentPort.postMessage(audit(workerData.bin,workerData.roots));
else {
 const roots=collect();
 console.error(JSON.stringify(roots.map(r=>[r.seed,r.field,r.pattern,r.gap])));
 const blocks=await Promise.all([0,1].map(k=>new Promise((ok,fail)=>{
  const w=new Worker(new URL(import.meta.url),{workerData:{bin:process.argv[2],roots:roots.filter(r=>r.i%2===k)}});
  w.once('message',ok);w.once('error',fail);
 })));
 const rows=blocks.flat().sort((a,b)=>a.i-b.i).map(r=>{
  const path=r.mat.map(avg),switches=r.gap>=.05;
  return {...r,switches,challenger:summarize(path),effect:switches?avg(path):0};
 });
 console.log(JSON.stringify({cfg,rows}));
}
