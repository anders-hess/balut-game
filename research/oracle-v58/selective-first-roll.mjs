import assert from 'node:assert/strict';
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {mix,frozen} from './paired-card-value.mjs';

const cfg={prefixBase:939401000,discoveryBase:939501000,controlBase:939601000,
 pathsDiscovery:12,pathsControl:24,tail:7,workers:8,limit:384,perCell:2,margin:.06};
const faces=[1,2,3,4,5,6],phases=['opening','midgame'],kinds=['bank','hold'];
const phase=t=>t>=22?'opening':'midgame';
const avg=x=>x.reduce((s,v)=>s+v,0)/x.length;
const rolled=(p,a,f)=>({...p,currentDice:applyReroll(p.currentDice,a.held,Array(5).fill(f)),rollsRemaining:1});
function collect(){
 const {guide}=cachedV1Guide(512),pool=[],counts={};
 for(let i=0;i<cfg.limit;i++){
  const seed=cfg.prefixBase+i,seq=fairRollStream(seed);
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let t=0;t<=16;t++){
   const turnsRemaining=28-t;let currentDice=seq[t][0];
   for(let j=0;j<3;j++){
    const p={scorecard,currentDice,turnsRemaining,rollsRemaining:2-j},a=frozen(p,guide);
    if(t>0&&j===0&&(a.held?.length===4||a.type==='SCORE_NOW')){
     const stop=frozen({...p,rollsRemaining:0},guide);
     if(stop.smallPoints>0){
      const hs=uniqueSubsets(currentDice).filter(h=>h.length===4).map(held=>({type:'REROLL',held}));
      const cand=hs.filter(x=>actionId(x)!==actionId(a)).map(x=>({x,q:avg(faces.map(f=>guide(rolled(p,x,f)).bpiv))})).sort((x,y)=>y.q-x.q);
      const opts=[a,...(a.type==='SCORE_NOW'?cand.slice(0,2).map(x=>x.x):[stop,...cand.slice(0,1).map(x=>x.x)])];
      const legacy0=stop.type==='SCORE_NOW'?guide({...p,rollsRemaining:0}).bpiv:NaN;
      const v1=opts.map(x=>x.held?avg(faces.map(f=>guide(rolled(p,x,f)).bpiv)):legacy0);
      assert(Math.abs(v1[0]-guide(p).bpiv)<1e-10);
      if(opts.length>=3&&v1.every(v=>v<=v1[0]+1e-10)){
       const h=phase(turnsRemaining),kind=a.held?'hold':'bank',k=h+':'+kind;
       counts[k]=(counts[k]??0)+1;
       pool.push({p,seed,phase:h,kind,field:stop.category,opts,v1,rank:mix(seed^Math.imul(turnsRemaining,0x972d07))});
      }
     }
    }
    if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,a);break;}
    assert(j<2);currentDice=applyReroll(currentDice,a.held,seq[t][j+1]);
   }
  }
 }
 const samples=[],used=new Set(),fields=new Set();
 for(const h of phases)for(const kind of kinds)for(let j=0;j<cfg.perCell;j++){
   const group=pool.filter(x=>x.phase===h&&x.kind===kind&&!used.has(x.seed))
    .sort((a,b)=>Number(fields.has(a.field))-Number(fields.has(b.field))||a.rank-b.rank);
   if(group.length){const r=group[0];used.add(r.seed);fields.add(r.field);samples.push({...r,i:samples.length});}
 }
 assert(phases.every(h=>samples.some(r=>r.phase===h)));
 return {samples,counts};
}
function label(bin,roots,control){
 const {guide}=cachedV1Guide(512),play=p=>frozen(p,guide),den=7776n**BigInt(3*cfg.tail);
 return roots.map(r=>{
   const opts=control?[r.opts[0],r.opts[r.challenger]]:r.opts,after=new Map();
   const branches=opts.map(a=>faces.map(f=>{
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
   const paths=seqs.map(row=>branches.map(arm=>Number(faces.reduce((z,_,f)=>z+ns[row[arm[f]]]-ns[row[branches[0][f]]],0n))/Number(den*6n)));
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
 console.error(JSON.stringify({counts,roots:samples.map(r=>[r.seed,r.phase,r.kind,r.field])}));
 const screened=await batches(bin,samples,false);
 const nominees=screened.map(r=>{
  const challenger=r.means.slice(1).map((_,i)=>i+1).reduce((a,b)=>r.means[a].mean>=r.means[b].mean?a:b);
  const confidence=r.means[challenger].approx95;
  return {...r,challenger,nominate:r.means[challenger].mean>=cfg.margin&&(confidence?.[0]??-Infinity)>0};
 });
 const audit=phases.flatMap(h=>{
   const group=nominees.filter(r=>r.phase===h).sort((a,b)=>b.means[b.challenger].mean-a.means[a.challenger].mean);
   const qualified=group.filter(r=>r.nominate);
   return qualified.length?qualified:group.slice(0,1);
 }).map(({paths,means,cards,...r})=>r);
 console.error(JSON.stringify({audited:audit.map(r=>[r.seed,r.nominate,r.challenger])}));
 const controlled=await batches(bin,audit,true);
 console.log(JSON.stringify({cfg,counts,nominees,controlled}));
}
