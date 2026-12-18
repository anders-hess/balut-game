import assert from 'node:assert/strict';
import {filledCeiling} from './filled-category-reach.mjs';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {competition} from './slot-competition.mjs';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';

import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {readFileSync} from 'node:fs';
import {predict} from './afterstate-score-model.mjs';
import {mix,frozen,cardFeatures} from './paired-card-value.mjs';

const cfg={prefix:942701000,games:2048,screen:942801000,control:942901000,small:8,large:24,perCell:2,gap:.25};
const {guide}=cachedV1Guide(512),play=p=>frozen(p,guide);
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
function census(){
 const pool=[],counts={};
 for(let i=0;i<cfg.games;i++){
  const seed=cfg.prefix+i,seq=fairRollStream(seed);
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let t=0;t<=16;t++){
   let currentDice=seq[t][0];
   for(let j=0;j<3;j++){
    const p={currentDice,scorecard,turnsRemaining:28-t,rollsRemaining:2-j},base=play(p);
    if(t>0&&j===2){
     const phase=t<=6?'opening':'midgame',c=counts[phase]??={seen:0,dry:0,weak:0};
     c.seen++;
     const actions=CATEGORIES.flatMap(category=>{
      const q=bpivScoreNow(category,currentDice,scorecard,p.turnsRemaining);
      return q?[{type:'SCORE_NOW',category,...q}]:[];
     });
     const peak=positive=>Math.max(...actions.filter(a=>(a.smallPoints>0)===positive).map(a=>a.bpiv));
     const positive=peak(true),scratch=peak(false);
     const incumbent=actions.find(a=>a.category===base.category);
     const balut=actions.find(a=>a.category==='balut');
     const competitive=Number.isFinite(scratch)&&Math.abs(positive-scratch)<=cfg.gap;
     const kind=incumbent?.smallPoints>0&&competitive?(balut?.smallPoints===0?'balutAvailable':!balut?'balutFull':null)
       :incumbent?.category==='balut'&&incumbent.smallPoints===0?'alreadyScratchBalut':null;
     if(kind&&actions.some(a=>a.category!==base.category&&a.smallPoints===0)){
      c[kind]=(c[kind]??0)+1;pool.push({seed,p,phase,kind,actions,base:base.category,v1:guide(p).category,rank:mix(seed^Math.imul(t,0x972d07))});
     }
    }
    if(base.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,base);break;}
    currentDice=applyReroll(currentDice,base.held,seq[t][j+1]);
   }
  }
 }
 const roots=[],used=new Set();
 for(const h of ['opening','midgame'])for(const k of ['balutAvailable','balutFull','alreadyScratchBalut']){
  const fields=new Set();
  for(let i=0;i<cfg.perCell;i++){
   const r=pool.filter(r=>r.phase===h&&r.kind===k&&!used.has(r.seed)).sort((a,b)=>Number(fields.has(a.base))-Number(fields.has(b.base))||a.rank-b.rank)[0];
   if(!r)break;
   used.add(r.seed);fields.add(r.base);roots.push(r);
  }
 }
 return {roots,counts};
}
function panel(r,seed,n,bin){
 const cards=[],map=new Map(),paths=[];
 for(let j=0;j<n;j++){
  const seq=fairRollStream(seed+j);
  paths.push([r.actions[r.baseIndex],r.actions[r.altIndex]].map(a=>{
   const card=suffixBoundary(r.p,a,seq,7,play),key=JSON.stringify(card);
   if(!map.has(key)){map.set(key,cards.length);cards.push(card);}
   return map.get(key);
  }));
 }
 const ns=[],den=7776n**21n;
 for(let i=0;i<cards.length;i+=64){
  const b=boundaryBatchValues(bin,cards.slice(i,i+64),7,{mode:'shared',cap:100000});
  assert.equal(b.denominator,den);
  if(!i)assert.equal(b.numerators[0],boundaryBatchValues(bin,[cards[0]],7,{mode:'cold',cap:100000}).numerators[0]);
  ns.push(...b.numerators);
 }
 return paths.map(row=>row.map(i=>Number(ns[i]-ns[row[0]])/Number(den)));
}
function best(v,base){return v.reduce((k,x,j)=>x>v[k]+1e-12?j:k,base);}
const {roots,counts}=census(),bin=process.argv[2];assert(bin);
console.error(JSON.stringify({counts,seeds:roots.map(r=>r.seed)}));
for(const [i,r] of roots.entries()){
 r.baseIndex=r.actions.findIndex(a=>a.category===r.base);assert(r.baseIndex>=0);
 r.v1Index=r.actions.findIndex(a=>a.category===r.v1);assert(r.v1Index>=0);
 const cards=r.actions.map(a=>applyScore(r.p.scorecard,r.p.currentDice,a));
 r.ceilings=cards.map(filledCeiling);
 r.prior=cards.map(c=>predict(model,cardFeatures(c)));
 r.flex=cards.map((c,j)=>r.prior[j]+flexibility(c));
 r.corrected=r.flex.map((v,j)=>v+.6*(r.ceilings[j]-r.ceilings[r.baseIndex]));
 const options=r.actions.flatMap((a,j)=>j!==r.baseIndex&&a.smallPoints===0?[j]:[]);
 assert(options.length>0);
 r.altIndex=options.reduce((best,j)=>r.corrected[j]>r.corrected[best]?j:best);
 r.screen=panel(r,cfg.screen+128*i,cfg.small,bin);

}
for(const [i,r] of roots.entries())r.control=panel(r,cfg.control+128*i,cfg.large,bin);
console.log(JSON.stringify({cfg,counts,roots}));
