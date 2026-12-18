import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {applyReroll,fairRollStream,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {mix,frozen} from './paired-card-value.mjs';
const {guide}=cachedV1Guide(512),play=p=>frozen(p,guide);
const cfg={prefix:940001000,games:64,screen:940101000,control:940201000,small:4,large:16};
const types=['2111','221','11111','311'],phases=['opening','midgame'];
function panel(){
 const pool=[];
 for(let i=0;i<cfg.games;i++){
  const seed=cfg.prefix+i,seq=fairRollStream(seed);
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let t=0;t<=16;t++){
   let currentDice=seq[t][0];
   for(let j=0;j<3;j++){
    const p={currentDice,scorecard,turnsRemaining:28-t,rollsRemaining:2-j},a=play(p);
    if(j===1&&t>0){
     const freq=Array(7).fill(0);currentDice.forEach(x=>freq[x]++);
     const type=freq.filter(Boolean).sort((a,b)=>b-a).join('');
     if(types.includes(type)){
      const stop=play({...p,rollsRemaining:0}),field=stop.category;
      const open=CATEGORIES.filter(c=>scorecard[c].includes(null));
      const gaps=Object.fromEntries(open.filter(c=>BIG_POINT_RULES[c].type==='sum').map(c=>[c,BIG_POINT_RULES[c].threshold-scorecard[c].reduce((s,x)=>s+(x??0),0)]));
      pool.push({seed,p,a,stop,type,field,open,gaps,phase:t<=6?'opening':'midgame',rank:mix(seed^Math.imul(t,0x972d07))});
     }
    }
    if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,a);break;}
    currentDice=applyReroll(currentDice,a.held,seq[t][j+1]);
   }
  }
 }
 const roots=[],used=new Set(),fields=new Set(),masks=new Set(),bands=new Set();
 const band=r=>Object.values(r.gaps).map(x=>Math.floor(x/15)).join(',');
 const diversity=r=>Number(!fields.has(r.field))+Number(!masks.has(r.open.join()))+Number(!bands.has(band(r)));
 for(const phase of phases)for(const type of types){
  const group=pool.filter(r=>r.type===type&&r.phase===phase&&!used.has(r.seed)).sort((a,b)=>diversity(b)-diversity(a)||a.rank-b.rank);
  assert(group.length);const r=group[0];used.add(r.seed);fields.add(r.field);masks.add(r.open.join());bands.add(band(r));roots.push(r);
 }
 return roots;
}
export function slate(r){
 const opts=[r.stop,...uniqueSubsets(r.p.currentDice).filter(h=>h.length<5).map(held=>({type:'REROLL',held}))];
 const base=opts.findIndex(x=>actionId(x)===actionId(r.a));assert(base>=0);
 const moves=[],byScore=new Map(),byDice=new Map();
 function successor(dice,forced){
  const key=dice.join('')+(forced?actionId(forced):'');if(byDice.has(key))return byDice.get(key);
  const at={...r.p,currentDice:dice.slice(),rollsRemaining:0},score=forced??play(at),id=actionId(score);
  if(!byScore.has(id)){byScore.set(id,moves.length);moves.push({at,score});}
  const index=byScore.get(id);byDice.set(key,index);return index;
 }
 const weights=opts.map(a=>{
  const dice=a.held?applyReroll(r.p.currentDice,a.held,[0,0,0,0,0]):r.p.currentDice.slice();
  const empty=dice.flatMap((x,i)=>x===0?[i]:[]),w=new Map();
  function visit(k){
   if(k===empty.length){const j=successor(dice,a.held?null:a);w.set(j,(w.get(j)??0)+6**(5-empty.length));return;}
   for(let f=1;f<=6;f++){dice[empty[k]]=f;visit(k+1);}
  }
  visit(0);assert.equal([...w.values()].reduce((a,b)=>a+b,0),7776);
  return [...w];
 });
 return {opts,base,moves,weights};
}
function evaluate(bin,s,indices,seed,n){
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
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run();
function run(){
const roots=panel(),bin=process.argv[2];assert(bin);
const rows=roots.map((r,i)=>{
 const s=slate(r),paths=evaluate(bin,s,s.opts.map((_,j)=>j),cfg.screen+i*128,cfg.small);
 const means=s.opts.map((_,j)=>summarize(paths.map(p=>p[j])).mean);
 const best=means.reduce((k,x,j)=>x>means[k]+1e-12?j:k,s.base);
 const chosen=means[best]>=.06?best:s.base;
 return {...r,opts:s.opts,base:s.base,means,chosen,screenPaths:paths,successors:s.moves.length};
});
console.error(JSON.stringify(rows.map(r=>[r.seed,r.type,r.chosen,r.base])));
for(const [i,r] of rows.entries()){
 r.delta=r.chosen===r.base?Array(cfg.large).fill(0):evaluate(bin,slate(r),[r.base,r.chosen],cfg.control+i*128,cfg.large).map(v=>v[1]);
 r.effect=summarize(r.delta);
}
console.log(JSON.stringify({cfg,rows}));
}
