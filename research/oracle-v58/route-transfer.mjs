import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {price,evaluate,selectRoutes} from './last-roll-routes.mjs';
import {mix} from './paired-card-value.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {actionId} from './rollout-screen.mjs';
const cfg={games:1024,prefix:945401000,control:945501000,perCell:3,n:24};
const {guide}=cachedV1Guide(512);
const [mode,file,bin]=process.argv.slice(2);
if(mode==='plan'){
 const pools={};
 const {counts}=selectRoutes(cfg,(r,s)=>{
  const a=s.opts[s.base],b=s.opts[s.chosen];
  const slots=r.p.scorecard[r.route].filter(v=>v===null).length;
  const route=b.type==='SCORE_NOW'?(slots>=2?'stop-spare':'stop-last'):
   a.type==='SCORE_NOW'?'leave-stop':'hold-hold';
  const cell=r.phase+'/'+route;
  (pools[cell]??=[]).push({...r,slots,cell,accept:route==='stop-spare',base:actionId(a),alt:actionId(b),
    rank:mix(r.seed^Math.imul(r.t,0x972d07))});
 });
 const used=new Set(),rows=[],sizes={};
 for(const [cell,pool] of Object.entries(pools).sort((a,b)=>a[1].length-b[1].length||a[0].localeCompare(b[0]))){
  sizes[cell]=pool.length;let n=0;
  for(const r of pool.sort((a,b)=>a.rank-b.rank||a.seed-b.seed)){
   if(used.has(r.seed))continue;
   rows.push(r);used.add(r.seed);if(++n===cfg.perCell)break;
  }
  assert(n>0);
 }
 console.log(JSON.stringify({cfg,counts,sizes,rows}));
}else{
 assert.equal(mode,'control');
 const plan=JSON.parse(readFileSync(file));assert.deepEqual(plan.cfg,cfg);
 for(const [i,r] of plan.rows.entries()){
  const s=price(r.p,guide(r.p));assert.equal(actionId(s.opts[s.base]),r.base);assert.equal(actionId(s.opts[s.chosen]),r.alt);
  const values=evaluate(bin,s,[s.base,s.chosen],cfg.control+i*128,cfg.n).map(pair=>pair[1]);
  console.log(JSON.stringify({seed:r.seed,values}));
 }
}
