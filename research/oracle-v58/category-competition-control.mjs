import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {applyReroll,fairRollStream,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {mix,frozen} from './paired-card-value.mjs';

import {forecast} from './policy-bootstrap.mjs';
const bootstrap=process.argv[3]==='bootstrap';
import {fitComponents,componentForecast} from './component-aftercard.mjs';
const components=process.argv[3]==='components';
import {trainLocal,localForecast} from './local-aftercard.mjs';
const local=process.argv[3]==='local';
const multi=local||components||bootstrap||process.argv[3]==='multi';
const cfg={prefix:local?947001000:components?946701000:bootstrap?946301000:multi?946001000:945701000,games:256,control:local?947201000:components?946901000:bootstrap?946601000:multi?946201000:945901000,paths:local?16:24,perPhase:local?12:6,maxGap:.4};
const {guide}=cachedV1Guide(512),play=p=>frozen(p,guide);
function select(){
 const pool=[],counts={opening:0,midgame:0};
 for(let i=0;i<cfg.games;i++){
  const seed=cfg.prefix+i,stream=fairRollStream(seed);
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let t=0;t<=16;t++){
   let currentDice=stream[t][0];
   for(let j=0;j<3;j++){
    const p={scorecard,currentDice,turnsRemaining:28-t,rollsRemaining:2-j},a=play(p);
    if(a.type==='SCORE_NOW'){
     if(t>0){
      const phase=t<=6?'opening':'midgame';
      const choices=CATEGORIES.flatMap(category=>{
       const q=bpivScoreNow(category,currentDice,scorecard,28-t);
       return q?[{type:'SCORE_NOW',category,...q}]:[];
      }).sort((a,b)=>b.bpiv-a.bpiv);
      const base=choices.find(q=>q.category===a.category);
      const scratch=t%2===0;
      const alt=choices.find(q=>q.category!==base.category&&(q.smallPoints===0)===scratch);
      if(alt&&base.bpiv-alt.bpiv<=cfg.maxGap){
       counts[phase]++;
       pool.push({seed,p,phase,base,alt,...(multi?{v1:choices.find(q=>q.category===guide(p).category)}:{}),frozenChoice:a.category,rank:mix((local?947101000+i:components?seed:bootstrap?946401000+i:multi?946101000+i:seed)^Math.imul(t,0x972d07))});
      }
     }
     scorecard=applyScore(scorecard,currentDice,a);break;
    }
    currentDice=applyReroll(currentDice,a.held,stream[t][j+1]);
   }
  }
 }
 const roots=[],used=new Set(),cards=new Set();
 for(const phase of ['opening','midgame']){
  const fields=new Set(),pairs=new Set();
  for(let k=0;k<cfg.perPhase;k++){
   const group=pool.filter(r=>r.phase===phase&&(r.alt.smallPoints===0)===(k%2===0)&&!used.has(r.seed)&&!cards.has(JSON.stringify(r.p.scorecard)));
   const priority=r=>Number(!fields.has(r.base.category))+Number(!fields.has(r.alt.category))+Number(!pairs.has(r.base.category+'-'+r.alt.category));
   group.sort((a,b)=>priority(b)-priority(a)||a.rank-b.rank);assert(group.length);
   const r=group[0];fields.add(r.base.category);fields.add(r.alt.category);pairs.add(r.base.category+'-'+r.alt.category);
   used.add(r.seed);cards.add(JSON.stringify(r.p.scorecard));roots.push(r);
  }
 }
 return {roots,counts};
}
function label(r,i,offset,bin){
 const deck=[],index=new Map(),pairs=[];
 for(let j=0;j<cfg.paths;j++){
  const stream=fairRollStream(offset+i*128+j);
  pairs.push((multi?[r.base,r.alt,r.v1]:[r.base,r.alt]).map(a=>{
   const c=suffixBoundary(r.p,a,stream,7,play),key=JSON.stringify(c);
   if(!index.has(key)){index.set(key,deck.length);deck.push(c);}
   return index.get(key);
  }));
 }
 const out=boundaryBatchValues(bin,deck,7,{cap:100000,mode:'shared'});
 assert.equal(out.denominator,7776n**21n);
 assert.equal(out.numerators[0],boundaryBatchValues(bin,[deck[0]],7,{cap:100000,mode:'cold'}).numerators[0]);
 const differences=pairs.map(([a,b])=>Number(out.numerators[b]-out.numerators[a])/Number(out.denominator));
 return {...(multi?{v1Differences:pairs.map(([a,,b])=>Number(out.numerators[b]-out.numerators[a])/Number(out.denominator))}:{}),firstSeed:offset+i*128,distinctEndpoints:deck.length,differences,summary:summarize(differences)};
}
const {roots,counts}=select();
console.error(JSON.stringify(roots.map(r=>[r.seed,r.base.category,r.alt.category])));
const localFit=local?trainLocal(roots):null;
if(local)for(const r of roots)r.forecast=localForecast(r,localFit);
const cv=local?{n:localFit.train.length,best:localFit.best,candidates:localFit.candidates}:null;
const fit=components?fitComponents(play):null;
if(components)for(const r of roots)r.forecast=componentForecast(r,fit);
if(bootstrap)for(const [i,r] of roots.entries())r.forecast=forecast(r,i,play);
if((bootstrap||components||local)&&process.argv[4]==='--plan'){console.log(JSON.stringify({cfg,counts,roots,...(local?{cv}:{}),...(components?{fit}:{})}));process.exit(0);}
for(const [i,r] of roots.entries()){
 r.aftercards=[r.base,r.alt].map(a=>applyScore(r.p.scorecard,r.p.currentDice,a));
 r.control=label(r,i,cfg.control,process.argv[2]);
}
console.log(JSON.stringify({cfg,counts,roots,...(local?{cv}:{}),...(components?{fit}:{})}));
