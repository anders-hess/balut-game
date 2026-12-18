import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {price,evaluate,selectRoutes} from './last-roll-routes.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {actionId,applyScore} from './rollout-screen.mjs';
import {fairRollStream} from './paired-benchmark.mjs';
import {frozen,cardFeatures} from './paired-card-value.mjs';
import {predict} from './afterstate-score-model.mjs';
import {DIST} from '../../src/logic/oracle/probabilities.js';
const cfg={games:512,prefix:945001000,decision:945101000,control:945201000,n:24,confirm:48};
const {guide}=cachedV1Guide(512);
const model=JSON.parse(readFileSync(new URL('./paired-card-value-results.json',import.meta.url))).models.shared;
const {counts,rows}=selectRoutes(cfg);
const roots=['opening','midgame'].flatMap(phase=>rows.filter(r=>r.phase===phase).slice(0,2));
assert.equal(roots.length,4);
function proxy(s){
 // Integrate current outcomes first, retaining only successor weight differences.
 const weights=new Map();
 for(const [i,sign] of [[s.chosen,1],[s.base,-1]])for(const [j,w] of s.weights[i])
  weights.set(j,(weights.get(j)??0)+sign*w);
 const table=new Map();let expectation=0,total=0;
 for(const {values:dice,prob} of DIST[5]){
  let contrast=0;
  for(const [j,w] of weights){
   if(!w)continue;
   const {at,score}=s.moves[j],card=applyScore(at.scorecard,at.currentDice,score);
   const p={currentDice:dice,scorecard:card,rollsRemaining:0,turnsRemaining:at.turnsRemaining-1};
   const a=frozen(p,guide);
   contrast+=w/7776*predict(model,cardFeatures(applyScore(card,dice,a)));
  }
  table.set(dice.join(''),contrast);
  const multiplicity=Math.round(prob*7776);total+=multiplicity;expectation+=multiplicity/7776*contrast;
 }
 assert.equal(total,7776);
 return {expectation,table};
}
const output=[];
const checkOnly=process.argv[2]==='--check-proxy';
for(const [i,r] of roots.entries()){
 const s=price(r.p,guide(r.p)),start=cfg.decision+128*i;
 const {expectation,table}=proxy(s);
 if(checkOnly){
  let average=0;
  for(let u=0;u<7776;u++){
   let v=u;const dice=[];
   for(let d=0;d<5;d++){dice.push(v%6+1);v=Math.floor(v/6);}
   average+=table.get(dice.sort().join(''))/7776;
  }
  assert(Math.abs(average-expectation)<1e-10);
  console.log(r.seed,average-expectation);
  continue;
 }
 const raw=evaluate(process.argv[2],s,[s.base,s.chosen],start,cfg.n).map(v=>v[1]);
 const centered=raw.map((_,k)=>{
  const hand=fairRollStream(start+k)[r.t+1][0].slice().sort().join('');
  return table.get(hand)-expectation;
 });
 const adj=raw.map((d,k)=>d-centered[k]);
 const choose=xs=>xs.reduce((a,b)=>a+b,0)>0;
 output.push({seed:r.seed,phase:r.phase,t:r.t,base:actionId(s.opts[s.base]),alt:actionId(s.opts[s.chosen]),
  raw,centered,adj,expectation,rawSwitch:choose(raw),adjSwitch:choose(adj)});
}
if(checkOnly)process.exit(0);
for(const [i,r] of roots.entries()){
 const s=price(r.p,guide(r.p));
 output[i].control=evaluate(process.argv[2],s,[s.base,s.chosen],cfg.control+128*i,cfg.confirm).map(v=>v[1]);
}
console.log(JSON.stringify({cfg,counts,rows:output}));
