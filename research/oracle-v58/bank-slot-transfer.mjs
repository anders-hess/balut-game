import assert from 'node:assert/strict';
import {calcTotals} from '../../src/logic/scoring.js';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {applyReroll,fairRollStream,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {mix,frozen} from './paired-card-value.mjs';


const cfg={prefix:941501000,screen:941601000,control:941701000,games:512,pairs:3,nScreen:12,nControl:32,gap:.30};
const {guide}=cachedV1Guide(512),play=p=>frozen(p,guide);
function outcomes(p,a){
 if(a.type==='SCORE_NOW')return [{at:p,score:a,w:6}];
 assert.equal(a.held.length,4);assert.equal(p.rollsRemaining,1);
 return [1,2,3,4,5,6].map(face=>{
  const at={...p,rollsRemaining:0,currentDice:applyReroll(p.currentDice,a.held,Array(5).fill(face))};
  return {at,score:play(at),w:1};
 });
}
function select(){
 const pool=[],counts={};
 for(let i=0;i<cfg.games;i++){
  const seed=cfg.prefix+i,seq=fairRollStream(seed);
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let t=0;t<=16;t++){
   let currentDice=seq[t][0];
   for(let j=0;j<3;j++){
    const p={scorecard,currentDice,turnsRemaining:28-t,rollsRemaining:2-j},base=play(p);
    if(t>0&&j===1){
     const phase=t<=6?'opening':'midgame';
     const c=counts[phase]??={seen:0,oneDie:0,positive:0,marked:0,ordinary:0};
     c.seen++;
     if(base.held?.length===4){
      c.oneDie++;
      const alt=play({...p,rollsRemaining:0});
      if(alt.smallPoints>0){
       c.positive++;
       const gap=guide(p).bpiv-bpivScoreNow(alt.category,currentDice,scorecard,p.turnsRemaining).bpiv;
       assert(gap>=-1e-9);
       if(gap<=cfg.gap){
        const slots=scorecard[alt.category].filter(x=>x===null).length;
        const bank=calcTotals(applyScore(scorecard,currentDice,alt)).totalBig-calcTotals(scorecard).totalBig;
        const group=slots===1||bank>0?'marked':'ordinary';c[group]++;
        const shape=[...new Set(currentDice)].map(v=>currentDice.filter(x=>x===v).length).sort((a,b)=>b-a).join('');
        pool.push({seed,p,base,alt,phase,gap,slots,bank,group,shape,rank:mix(seed^Math.imul(t,0x972d07))});
       }
      }
     }
    }
    if(base.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,base);break;}
    currentDice=applyReroll(currentDice,base.held,seq[t][j+1]);
   }
  }
 }
 const roots=[],used=new Set();
 for(const phase of ['opening','midgame']){
  const fields=new Set(),shapes=new Set();
  const cell=pool.filter(r=>r.phase===phase);
  for(let j=0;j<cfg.pairs;j++){
   const available=g=>cell.filter(r=>r.group===g&&!used.has(r.seed));
   const diversity=r=>Number(!fields.has(r.alt.category))+Number(!shapes.has(r.shape));
   const marked=available('marked').sort((a,b)=>diversity(b)-diversity(a)||a.rank-b.rank)[0];
   if(!marked)break;
   used.add(marked.seed);
   const distance=r=>2*Number(r.alt.category!==marked.alt.category)+Number(r.shape!==marked.shape)+Math.abs(r.gap-marked.gap);
   const other=available('ordinary').sort((a,b)=>distance(a)-distance(b)||a.rank-b.rank)[0];
   assert(other);used.add(other.seed);fields.add(marked.alt.category);shapes.add(marked.shape);
   roots.push(marked,other);
  }
 }
 return {roots,counts};
}
function panel(r,firstSeed,n,bin){
 const moves=new Map(),arms=[r.base,r.alt].map(a=>outcomes(r.p,a).map(({at,score,w})=>{
  const key=actionId(score);if(!moves.has(key))moves.set(key,{at,score,i:moves.size});
  return [moves.get(key).i,w];
 }));
 const index=new Map(),deck=[],rows=[];
 for(let k=0;k<n;k++){
  const stream=fairRollStream(firstSeed+k);
  rows.push([...moves.values()].map(({at,score})=>{
   const card=suffixBoundary(at,score,stream,7,play),key=JSON.stringify(card);
   if(!index.has(key)){index.set(key,deck.length);deck.push(card);}return index.get(key);
  }));
 }
 const nums=[],den=7776n**21n;
 for(let j=0;j<deck.length;j+=64){
  const b=boundaryBatchValues(bin,deck.slice(j,j+64),7,{cap:100000,mode:'shared'});
  assert.equal(b.denominator,den);if(!j)assert.equal(b.numerators[0],boundaryBatchValues(bin,[deck[0]],7,{cap:100000,mode:'cold'}).numerators[0]);nums.push(...b.numerators);
 }
 const differences=rows.map(row=>{
  const [v,u]=arms.map(arm=>arm.reduce((s,[i,w])=>s+BigInt(w)*nums[row[i]],0n));
  return Number(u-v)/Number(6n*den);
 });
 return {firstSeed,differences,...summarize(differences)};
}
const {roots,counts}=select();
console.error(JSON.stringify({counts,roots:roots.map(r=>r.seed)}));
for(const [i,r] of roots.entries()){
 r.screen=panel(r,cfg.screen+128*i,cfg.nScreen,process.argv[2]);

}
for(const [i,r] of roots.entries())r.control=panel(r,cfg.control+128*i,cfg.nControl,process.argv[2]);
console.log(JSON.stringify({cfg,counts,roots}));
