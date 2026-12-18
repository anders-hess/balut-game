import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {applyReroll,fairRollStream,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {mix,frozen,cardFeatures} from './paired-card-value.mjs';
import {predict} from './afterstate-score-model.mjs';

const cfg={prefix:941201000,screen:941301000,control:941401000,games:128,perCell:2,nScreen:12,nControl:32,margin:.05};
const model=JSON.parse(readFileSync(new URL('./paired-card-value-results.json',import.meta.url))).models.shared;
const {guide}=cachedV1Guide(512),play=p=>frozen(p,guide);
function outcomes(p,a){
 if(a.type==='SCORE_NOW')return [{at:p,score:a,w:6}];
 assert.equal(a.held.length,4);assert.equal(p.rollsRemaining,1);
 return [1,2,3,4,5,6].map(face=>{
  const at={...p,rollsRemaining:0,currentDice:applyReroll(p.currentDice,a.held,Array(5).fill(face))};
  return {at,score:play(at),w:1};
 });
}
function value(p,a){
 return outcomes(p,a).reduce((s,{at,score,w})=>s+w*predict(model,cardFeatures(applyScore(p.scorecard,at.currentDice,score))),0)/6;
}
function select(){
 const pool=[];
 for(let i=0;i<cfg.games;i++){
  const seed=cfg.prefix+i,seq=fairRollStream(seed);
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let t=0;t<=16;t++){
   let currentDice=seq[t][0];
   for(let j=0;j<3;j++){
    const p={scorecard,currentDice,turnsRemaining:28-t,rollsRemaining:2-j},base=play(p);
    if(t>0){
     let alt,kind;
     if(base.type==='SCORE_NOW'&&base.smallPoints>0){
      // Strongest other positive category by the fixed BPIV guide.
      alt=CATEGORIES.filter(c=>c!==base.category).flatMap(category=>{
       const q=bpivScoreNow(category,currentDice,scorecard,p.turnsRemaining);
       return q?.smallPoints>0?[{type:'SCORE_NOW',category,...q}]:[];
      }).sort((a,b)=>b.bpiv-a.bpiv)[0];kind='category';
     }else if(j===1&&base.held?.length===4){
      alt=play({...p,rollsRemaining:0});kind='timing';
     }
     if(alt?.smallPoints>0){
      const advantage=value(p,alt)-value(p,base);
      if(advantage>=.05)pool.push({seed,p,base,alt,kind,advantage,phase:t<=6?'opening':'midgame',rank:mix(seed^Math.imul(t*3+j,0x972d07))});
     }
    }
    if(base.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,base);break;}
    currentDice=applyReroll(currentDice,base.held,seq[t][j+1]);
   }
  }
 }
 const roots=[],counts={},seeds=new Set(),fields=new Set(),patterns=new Set();
 for(const phase of ['opening','midgame'])for(const kind of ['category','timing']){
  const cell=pool.filter(r=>r.phase===phase&&r.kind===kind);counts[phase+'-'+kind]=cell.length;
  for(let k=0;k<cfg.perCell;k++){
   const diversity=r=>Number(!fields.has(r.alt.category))+Number(!patterns.has([...r.p.currentDice].sort().join('')));
   const r=cell.filter(x=>!seeds.has(x.seed)).sort((a,b)=>diversity(b)-diversity(a)||a.rank-b.rank)[0];
   if(!r)break;
   roots.push(r);seeds.add(r.seed);fields.add(r.alt.category);patterns.add([...r.p.currentDice].sort().join(''));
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
 r.switch=r.screen.mean>=cfg.margin&&(r.screen.approx95?.[0]??0)>0;
}
for(const [i,r] of roots.entries())r.control=panel(r,cfg.control+128*i,cfg.nControl,process.argv[2]);
console.log(JSON.stringify({cfg,counts,roots}));
