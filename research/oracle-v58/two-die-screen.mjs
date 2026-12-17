import assert from 'node:assert/strict';
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {mix,frozen} from './paired-card-value.mjs';

const cfg={prefixBase:939701000,discoveryBase:939801000,controlBase:939901000,
 pathsDiscovery:6,pathsControl:16,tail:7,workers:2,limit:96,perCell:2,margin:.06};
const faces=[1,2,3,4,5,6],phases=['opening','midgame'],kinds=['bank','hold'];
const phase=t=>t>=22?'opening':'midgame';
const avg=x=>x.reduce((s,v)=>s+v,0)/x.length;
const pairs=faces.flatMap(first=>faces.map(second=>[first,second]));
function rolled(p,a,pair){
 const mask=applyReroll(p.currentDice,a.held,[0,0,0,0,0]);
 let j=0;
 const currentDice=mask.map(v=>v||pair[j++]);
 assert.equal(j,5-a.held.length);
 return {...p,currentDice,rollsRemaining:1};
}
assert.deepEqual(rolled({currentDice:[2,5,2,3,6]}, {held:[2,3,6]},[1,4]).currentDice,[2,1,4,3,6]);
function collect(){
 const {guide}=cachedV1Guide(512),pool=[],counts={};
 for(let i=0;i<cfg.limit;i++){
  const seed=cfg.prefixBase+i,seq=fairRollStream(seed);
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let t=0;t<=16;t++){
   const turnsRemaining=28-t;let currentDice=seq[t][0];
   for(let j=0;j<3;j++){
    const p={scorecard,currentDice,turnsRemaining,rollsRemaining:2-j},a=frozen(p,guide);
    if(t>0&&j===0){
     const h=phase(turnsRemaining);
     counts[h+'Seen']=(counts[h+'Seen']??0)+1;
     if(a.held?.length===3){
      assert.equal(actionId(a),actionId(guide(p)));
      const stop=frozen({...p,rollsRemaining:0},guide);
      pool.push({p,a,stop,phase:h,seed,field:stop.category,pattern:[...currentDice].sort().join(''),
       rank:mix(seed^Math.imul(turnsRemaining,0x972d07))});
      counts[h+'Eligible']=(counts[h+'Eligible']??0)+1;
     }
    }
    if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,a);break;}
    assert(j<2);currentDice=applyReroll(currentDice,a.held,seq[t][j+1]);
   }
  }
 }
 const samples=[],used=new Set(),fields=new Set(),patterns=new Set();
 for(const h of phases)for(let j=0;j<cfg.perCell;j++){
  const diversity=r=>Number(!fields.has(r.field))+Number(!patterns.has(r.pattern));
  const group=pool.filter(r=>r.phase===h&&!used.has(r.seed)).sort((a,b)=>diversity(b)-diversity(a)||a.rank-b.rank);
  const r=group[0];assert(r);const {p,a,stop}=r;
  const q=x=>avg(pairs.map(pair=>guide(rolled(p,x,pair)).bpiv));
  const holds=uniqueSubsets(p.currentDice).filter(h=>[3,4].includes(h.length)).map(held=>({type:'REROLL',held}))
   .filter(x=>actionId(x)!==actionId(a)).map(x=>({x,q:q(x)})).sort((a,b)=>b.q-a.q);
  const opts=[a];
  for(const size of [3,4]){
   const runner=holds.find(v=>v.x.held.length===size);if(runner)opts.push(runner.x);
  }
  if(stop.smallPoints>0)opts.push(stop);
  assert(opts.length>=3);assert(Math.abs(q(a)-guide(p).bpiv)<1e-10);
  const v1=opts.map(x=>x.held?q(x):bpivScoreNow(x.category,p.currentDice,p.scorecard,p.turnsRemaining).bpiv);
  used.add(r.seed);fields.add(r.field);patterns.add(r.pattern);samples.push({...r,opts,v1,i:samples.length});
 }
 assert(phases.every(h=>samples.some(r=>r.phase===h)));
 return {samples,counts};
}
function label(bin,roots,control){
 const {guide}=cachedV1Guide(512),play=p=>frozen(p,guide),den=7776n**BigInt(3*cfg.tail);
 return roots.map(r=>{
   const opts=control?[r.opts[0],r.opts[r.challenger]]:r.opts,after=new Map();
   const branches=opts.map(a=>pairs.map(f=>{
     const at=a.held?rolled(r.p,a,f):r.p, action=a.held?play(at):a;
     const key=(action.held?at.currentDice.join(''):'')+':'+actionId(action);
     if(!after.has(key))after.set(key,{at,action,i:after.size});
     return after.get(key).i;
   }));
   const map=new Map(),cards=[],seqs=[],n=control?cfg.pathsControl:cfg.pathsDiscovery;
   for(let j=0;j<n;j++){
     const seq=fairRollStream((control?cfg.controlBase:cfg.discoveryBase)+r.i*128+j);
     seqs.push([...after.values()].map(({at,action})=>{
       const c=suffixBoundary(at,action,seq,cfg.tail,play),key=JSON.stringify(c);
       if(!map.has(key)){map.set(key,cards.length);cards.push(c);}
       return map.get(key);
     }));
   }
   const ns=[];for(let j=0;j<cards.length;j+=64){
     const x=boundaryBatchValues(bin,cards.slice(j,j+64),7,{mode:'shared',cap:100000,timeout:180000});
     assert.equal(x.denominator,den);
     if(j===0&&r.i%3===0)assert.equal(x.numerators[0],boundaryBatchValues(bin,cards.slice(0,1),7,{mode:'cold',cap:100000}).numerators[0]);
     ns.push(...x.numerators);
   }
   const paths=seqs.map(row=>branches.map(arm=>Number(pairs.reduce((z,_,f)=>z+ns[row[arm[f]]]-ns[row[branches[0][f]]],0n))/Number(den*36n)));
   return {...r,paths,means:opts.map((_,k)=>summarize(paths.map(v=>v[k]))),cards:cards.length};
 });
}
async function batches(bin,roots,control){
 const by=await Promise.all(Array.from({length:Math.min(cfg.workers,roots.length)},(_,w)=>new Promise((res,rej)=>{
  const worker=new Worker(new URL(import.meta.url),{workerData:{bin,roots:roots.filter((_,k)=>k%Math.min(cfg.workers,roots.length)===w),control}});
  worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
 })));
 return by.flat().sort((a,b)=>a.i-b.i);
}
if(!isMainThread)parentPort.postMessage(label(workerData.bin,workerData.roots,workerData.control));
else {
 const bin=process.argv[2];assert(bin);
 const {samples,counts}=collect();
 console.error(JSON.stringify({counts,roots:samples.map(r=>[r.seed,r.phase,r.field])}));
 const screened=await batches(bin,samples,false);
 const nominees=screened.map(r=>{
  const challenger=r.means.slice(1).map((_,i)=>i+1).reduce((a,b)=>r.means[a].mean>=r.means[b].mean?a:b);
  const confidence=r.means[challenger].approx95;
  return {...r,challenger,nominate:r.means[challenger].mean>=cfg.margin&&(confidence?.[0]??-Infinity)>0};
 });
 const audit=nominees.map(({paths,means,cards,...r})=>r);
 console.error(JSON.stringify({audited:audit.map(r=>[r.seed,r.nominate,r.challenger])}));
 const controlled=await batches(bin,audit,true);
 console.log(JSON.stringify({cfg,counts,nominees,controlled}));
}
