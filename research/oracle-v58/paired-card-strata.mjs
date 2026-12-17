import assert from 'node:assert/strict';
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {mix,frozen} from './paired-card-value.mjs';

const cfg={prefixBase:938401000,suffixBase:938501000,paths:24,tail:7,workers:8,perCell:3};
const phase=t=>t>=22?'opening':'midgame';
const kinds=['hold','timing'],phases=['opening','midgame'],faces=[1,2,3,4,5,6];
const avg=x=>x.reduce((s,v)=>s+v,0)/x.length;
const variance=x=>{const mu=avg(x);return avg(x.map(v=>(v-mu)**2));};
function collect(){
  const {guide}=cachedV1Guide(512),roots=[],seen=new Set(),counts={};
  for(let i=0;i<1024;i++){
    const seed=cfg.prefixBase+i,h=phases[mix(seed^0x419c)&1],kind=kinds[mix(seed^0x7f581)&1],k=h+':'+kind;
    if((counts[k]??0)>=cfg.perCell)continue;
    const seq=fairRollStream(seed),pool=[];
    let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    for(let t=0;t<=16;t++){
      const turnsRemaining=28-t;let currentDice=seq[t][0];
      for(let j=0;j<3;j++){
        const p={scorecard,currentDice,rollsRemaining:2-j,turnsRemaining};
        const a=frozen(p,guide);
        if(t>0&&j===1&&phase(turnsRemaining)===h&&(a.held?.length===4||(kind==='timing'&&a.type==='SCORE_NOW'))){
          const stop=frozen({...p,rollsRemaining:0},guide);
          const holds=uniqueSubsets(currentDice).filter(held=>held.length===4).map(held=>({type:'REROLL',held}));
          const b=(kind==='timing'?a.type==='SCORE_NOW'?holds:[stop]:holds)
            .filter(x=>actionId(a)!==actionId(x));
          if(b.length)pool.push({p,a,b:b[mix(seed^Math.imul(turnsRemaining,13))%b.length]});
        }
        if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,a);break;}
        assert(j<2);currentDice=applyReroll(currentDice,a.held,seq[t][j+1]);
      }
    }
    for(const r of pool.sort((a,b)=>mix(seed+a.p.turnsRemaining)-mix(seed+b.p.turnsRemaining))){
      const key=CATEGORIES.map(c=>r.p.scorecard[c].map(x=>x??-1).sort((a,b)=>a-b).join(',')).join('|');
      if(seen.has(key))continue;
      seen.add(key);counts[k]=(counts[k]??0)+1;
      roots.push({...r,seed,phase:h,kind,i:roots.length});break;
    }
    if(roots.length===cfg.perCell*kinds.length*phases.length)break;
  }
  assert.equal(roots.length,12);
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
function measure(r){
 const draws=r.mat.map(avg),observed=r.mat.map((m,i)=>m[r.facesDrawn[i]]),
   total=variance(r.mat.flat()),marginal=variance(draws),face=variance(faces.map((_,i)=>avg(r.mat.map(v=>v[i]))));
 assert(Math.abs(total-marginal-avg(r.mat.map(variance)))<1e-10);
 const cost=r.endpointCosts.enum/r.endpointCosts.sampled;
 return {...r,means:{enum:summarize(draws),sampled:summarize(observed)},variance:{total,marginal,face},
           ratios:{samePaths:marginal/total,equalEndpoints:marginal/total*cost,balancedFace:(total-face)/total,cost}};
}
if(!isMainThread)parentPort.postMessage(audit(workerData.bin,workerData.roots));
else{
  const bin=process.argv[2];assert(bin);const roots=collect();
  console.error(JSON.stringify(roots.map(r=>[r.seed,r.phase,r.kind])));
  const blocks=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{bin,roots:roots.filter(r=>r.i%cfg.workers===w)}});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const measured=blocks.flat().sort((a,b)=>a.i-b.i).map(measure);
  const summary=Object.fromEntries(['all',...phases,...kinds].map(k=>{
    const z=measured.filter(r=>k==='all'||[r.phase,r.kind].includes(k));
    return [k,{n:z.length,ratios:Object.fromEntries(['samePaths','equalEndpoints','balancedFace','cost'].map(x=>[x,summarize(z.map(r=>r.ratios[x]))])),
      belowOne:z.filter(r=>r.ratios.equalEndpoints<1).length}];
  }));
  console.log(JSON.stringify({cfg,summary,measured}));
}
