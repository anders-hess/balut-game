import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {frozen} from './paired-card-value.mjs';
import {actionId,applyScore} from './rollout-screen.mjs';
import {applyReroll,fairRollStream} from './paired-benchmark.mjs';
import {slate} from './balanced-last-roll.mjs';
import {evaluate} from './last-roll-routes.mjs';

const cfg={prefix:944601000,discovery:944701000,control:944801000,n:12,small:8,large:24};
const {guide}=cachedV1Guide(512),play=p=>frozen(p,guide);
const rows=[];
for(let i=0;i<cfg.n;i++){
 const seed=cfg.prefix+i,phase=i<6?'opening':'midgame',t=phase==='opening'?1+i:7+Math.floor((i-6)*9/5);
 const seq=fairRollStream(seed);let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
 const row={seed,t,phase};rows.push(row);
 for(let u=0;u<=t;u++){
  let dice=seq[u][0];
  for(let j=0;j<3;j++){
   const p={scorecard:card,currentDice:dice,turnsRemaining:28-u,rollsRemaining:2-j},a=play(p);
   if(u===t&&j===1){
    row.p=p;row.a=a;row.stop=a.type==='SCORE_NOW'?a:play({...p,rollsRemaining:0});break;
   }
   if(a.type==='SCORE_NOW'){card=applyScore(card,dice,a);break;}
   dice=applyReroll(dice,a.held,seq[u][j+1]);
  }
 }
}
const bin=process.argv[2];
for(const [i,r] of rows.entries()){
 if(!r.p)continue;
 const s=slate(r),indices=s.opts.map((_,j)=>j);
 const paths=evaluate(bin,s,indices,cfg.discovery+i*128,cfg.small);
 const means=indices.map(j=>paths.reduce((sum,p)=>sum+p[j],0)/paths.length);
 const alt=indices.filter(j=>j!==s.base).reduce((a,b)=>means[b]>means[a]+1e-12?b:a);
 Object.assign(r,{base:s.base,alt,actions:s.opts.map(actionId),means,propose:means[alt]>1e-12});
}
for(const [i,r] of rows.entries()){
 if(!r.p)continue;
 r.control=evaluate(bin,slate(r),[r.base,r.alt],cfg.control+i*128,cfg.large).map(p=>p[1]);
}
console.log(JSON.stringify({cfg,rows}));
