import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {price,evaluate,selectRoutes} from './last-roll-routes.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {actionId} from './rollout-screen.mjs';
const {guide}=cachedV1Guide(512);
const cfg={games:512,prefix:943401000,decision:943501000,control:943601000,
 decisionN:16,controlN:48,stride:128,margin:.05,tCritical:2.131449546};
const [mode,planPath,bin]=process.argv.slice(2);
if(mode==='plan'){
 const {counts,rows}=selectRoutes(cfg);
 assert(rows.length>0 && rows.length<=8);
 for(const r of rows){
  const s=price(r.p,guide(r.p)); r.base=actionId(s.opts[s.base]);r.alt=actionId(s.opts[s.chosen]);
 }
 console.log(JSON.stringify({cfg,counts,rows}));
}else{
 assert.equal(mode,'evaluate');
 const plan=JSON.parse(readFileSync(planPath));assert.deepEqual(plan.cfg,cfg);
 for(const [i,r] of plan.rows.entries()){
  const s=price(r.p,guide(r.p));
  assert.equal(actionId(s.opts[s.base]),r.base);assert.equal(actionId(s.opts[s.chosen]),r.alt);
  const measure=(start,n)=>evaluate(bin,s,[s.base,s.chosen],start+i*cfg.stride,n).map(v=>v[1]);
  const decision=measure(cfg.decision,cfg.decisionN),mean=decision.reduce((a,b)=>a+b)/decision.length;
  const se=Math.sqrt(decision.reduce((a,b)=>a+(b-mean)**2,0)/(decision.length*(decision.length-1)));
  const lower=mean-cfg.tCritical*se,accept=lower>cfg.margin;
  const control=measure(cfg.control,cfg.controlN);
  console.log(JSON.stringify({i,seed:r.seed,phase:r.phase,decision,lower,accept,control}));
 }
}
