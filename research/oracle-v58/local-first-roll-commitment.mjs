import assert from 'node:assert/strict';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {calcTotals} from '../../src/logic/scoring.js';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {DIST,uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {expanded,band} from './local-two-roll-zero-risk.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const singleWeight=7776, weight=singleWeight**2;
const cfg={tail:7,workers:8,rootsPerStratum:3,train:32,test:48,gap:.20,
  rootBase:925701000,suffixBase:925801000};
// The first 16 paths nominate an alternative. The next 16 paths confirm
// only that nominated alternative; the final 64 are never used to switch.
const nominateMin=.06, confirmMin=.02, oneSidedZ=1.645;
const den=BigInt(weight)*7776n**BigInt(3*cfg.tail);
const bp=n=>Number(n)/Number(den);
const same=(a,b)=>actionId(a)===actionId(b);
function exactKey(card){
  const {categoryTotals,totalSmall}=calcTotals(card);
  return JSON.stringify([...CATEGORIES.map(c=>card[c].filter(x=>x===null).length),
    ...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
    ...['straight','fullHouse','balut'].map(c=>card[c].filter(x=>x>0).length),totalSmall]);
}
function outcomes(held){
  assert(held.length<5);
  const n=5-held.length;
  const out=DIST[n].map(({values,prob})=>({dice:[...held,...values],w:Math.round(prob*singleWeight)}));
  assert.equal(out.reduce((s,v)=>s+v.w,0),singleWeight);
  return out;
}
function shortlist(p,a,guide,k){
  const key=h=>h.join(',');
  const counts=h=>Object.fromEntries([1,2,3,4,5,6].map(d=>[d,h.filter(x=>x===d).length]));
  const contains=(a,b)=>{const aC=counts(a),bC=counts(b);return Object.keys(bC).every(d=>aC[d]>=bC[d]);};
  const helds=uniqueSubsets(p.currentDice).filter(h=>k===0?
    h.length===a.held.length+1&&contains(h,a.held):
    h.length===a.held.length-1&&contains(a.held,h));
  const options=[a.held,...helds.filter(h=>key(h)!==key(a.held))].map(held=>({
    a:{type:'REROLL',held},
    q:outcomes(held).reduce((s,{dice,w})=>s+w*guide({...p,currentDice:dice,rollsRemaining:1}).bpiv,0)/singleWeight}));
  const base=options[0];
  assert(Math.abs(base.q-a.bpiv)<1e-10);
  const alt=options.slice(1).sort((a,b)=>b.q-a.q)[0];
  if(!alt)return null;
  assert(base.q>=alt.q-1e-10);
  return base.q-alt.q<=cfg.gap?[base,alt]:null;
}
function replay(guide,seed,h,k){
  let scorecard=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const seq=fairRollStream(seed);
  for(let turn=0;turn<14;turn++){
    const turnsRemaining=28-turn;
    if(turnsRemaining<(h===0?22:12))break;
    let currentDice=seq[turn][0];
    for(let n=0;n<3;n++){
      const p={scorecard,currentDice,rollsRemaining:2-n,turnsRemaining},a=guide(p);
      if(n===0&&band(turnsRemaining)===(h===0?'opening':'midgame')&&
        a.type==='REROLL'&&a.held.length>=2&&a.held.length<=3){
        const actions=shortlist(p,a,guide,k);
        if(actions)return {seed,p,h,k,actions};
        // Do not cherry-pick the later occurrences of a poorly contested root.
        return null;
      }
      if(a.type==='SCORE_NOW'){scorecard=applyScore(scorecard,currentDice,expanded(p,a));break;}
      currentDice=applyReroll(currentDice,a.held,seq[turn][n+1]);
    }
  }
  return null;
}
function collect(){
  const {guide}=cachedV1Guide(512),roots=[],scanned=[];
  for(const h of [0,1])for(const k of [0,1]){
    let count=0,i=0;
    for(;i<512&&count<cfg.rootsPerStratum;i++){
      const r=replay(guide,cfg.rootBase+4*i+2*h+k,h,k);
      if(r){roots.push(r);count++;}
    }
    assert.equal(count,cfg.rootsPerStratum);
    scanned.push({h,k,seeds:i});
  }
  assert(cfg.rootBase+2048<cfg.suffixBase);
  return {scanned,roots:roots.map((x,i)=>({...x,i}))};
}
function audit(bin,input){
  const {guide}=cachedV1Guide(512),continuation=p=>expanded(p,guide(p));
  return input.map(r=>{
    const groups=new Map();
    const branches=r.actions.map(({a})=>{
      const byScore=new Map();
      const add=(p,score,w)=>{
        const k=actionId(score);
        if(!groups.has(k))groups.set(k,{p,score,i:groups.size});
        const i=groups.get(k).i;
        byScore.set(i,(byScore.get(i)??0)+w);
      };
      for(const {dice,w} of outcomes(a.held)){
        const p={...r.p,currentDice:dice,rollsRemaining:1};
        const action=continuation(p);
        if(action.type==='SCORE_NOW')add(p,action,w*singleWeight);
        else for(const z of outcomes(action.held)){
          const last={...p,currentDice:z.dice,rollsRemaining:0};
          add(last,continuation(last),w*z.w);
        }
      }
      assert.equal([...byScore.values()].reduce((s,v)=>s+v,0),weight);
      return [...byScore];
    });
    const after=[...groups];
    const cards=new Map(),seq=[],paths=cfg.train+cfg.test;
    for(let j=0;j<paths;j++){
      const stream=fairRollStream(cfg.suffixBase+128*r.i+j);
      seq.push([...groups.values()].map(({p,score})=>{
        const card=suffixBoundary(p,score,stream,cfg.tail,continuation),key=exactKey(card);
        if(!cards.has(key))cards.set(key,{i:cards.size,card});
        return cards.get(key).i;
      }));
    }
    const input=[...cards.values()].map(x=>x.card);
    const nums=[];
    for(let i=0;i<input.length;i+=768){
      const ex=boundaryBatchValues(bin,input.slice(i,i+768),cfg.tail,{mode:'shared',cap:100000,timeout:140000});
      assert.equal(ex.denominator*BigInt(weight),den);
      nums.push(...ex.numerators);
    }
    const cold=boundaryBatchValues(bin,input.slice(0,2),cfg.tail,{mode:'cold',cap:100000});
    assert.deepEqual(nums.slice(0,2),cold.numerators);
    const values=seq.map(ix=>branches.map(arm=>arm.reduce((s,[z,w])=>s+BigInt(w)*nums[ix[z]],0n)));
    const actionLabels=r.actions.map((a,i)=>{
      const ds=values.map(q=>q[i]-q[0]);
      const train=summarize(ds.slice(0,cfg.train).map(bp)),test=summarize(ds.slice(cfg.train).map(bp));
      const [m,n]=[ds.slice(0,cfg.train),ds.slice(cfg.train)].map(x=>x.reduce((s,v)=>s+v,0n));
      assert(Math.abs(bp(m)/cfg.train-train.mean)<1e-12&&Math.abs(bp(n)/cfg.test-test.mean)<1e-12);
      return {...a,train,test,trainSum:String(m),testSum:String(n),
        nominate:summarize(ds.slice(0,16).map(bp)),
        confirm:summarize(ds.slice(16,32).map(bp))};
    });
    const nominee=actionLabels.reduce((i,x,j)=>x.nominate.mean>actionLabels[i].nominate.mean?j:i,0);
    const confirmation=actionLabels[nominee].confirm;
    const se=confirmation.approx95?(confirmation.approx95[1]-confirmation.mean)/1.96:0;
    const lower=confirmation.mean-oneSidedZ*se;
    const eligible=actionLabels[nominee].nominate.mean>=nominateMin;
    const pick=eligible&&lower>confirmMin?nominee:0;
    // Naive control: same 32 selection paths, no independent admission.
    const naive=actionLabels.reduce((i,x,j)=>x.train.mean>actionLabels[i].train.mean?j:i,0);
    const raw=actionLabels[naive].train.mean>=nominateMin?naive:0;
    console.error('verified root',r.i,'endpoints',input.length);
    return {i:r.i,seed:r.seed,h:r.h,k:r.k,turnsRemaining:r.p.turnsRemaining,dice:r.p.currentDice,
      actions:actionLabels,branches,nominee,eligible,lower,pick,raw,labels:after.length,endpoints:input.length};
  });
}
if(!isMainThread)parentPort.postMessage(audit(...workerData));
else{
  assert(process.argv[2]&&cfg.train+cfg.test<=128);
  const {scanned,roots}=collect();
  console.error(JSON.stringify({scanned,roots:roots.length}));
  const batches=await Promise.all(Array.from({length:cfg.workers},(_,w)=>new Promise((res,rej)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:[process.argv[2],roots.filter((_,i)=>i%cfg.workers===w)]});
    worker.once('message',res);worker.once('error',rej);worker.once('exit',c=>{if(c)rej(Error('worker '+c));});
  })));
  const rows=batches.flat().sort((a,b)=>a.i-b.i);
  assert.deepEqual(rows.map(x=>x.seed),roots.map(x=>x.seed));
  const summary=Object.fromEntries(['opening','midgame','combined'].map((m,h)=>{
    const g=rows.filter(r=>h===2||r.h===h);
    function result(key){
      const changed=g.filter(r=>r[key]>0);
      if(!changed.length)return {changes:0};
      const losses=changed.filter(r=>r.actions[r[key]].test.mean<0);
      return {changes:changed.length,losses:losses.length,
        rate:changed.length/g.length,
        acrossRoots:summarize(g.map(r=>r.actions[r[key]].test.mean)),
        observed:summarize(changed.map(r=>r.actions[r[key]].test.mean)),
        worst:changed.map(r=>({seed:r.seed,action:actionId(r.actions[r[key]].a),check:r.actions[r[key]].test}))
          .sort((a,b)=>a.check.mean-b.check.mean).slice(0,3)};
    }
    return [m,{roots:g.length,eligible:g.filter(r=>r.eligible).length,confirmed:result('pick'),naive:result('raw')}];
  }));
  console.log(JSON.stringify({cfg,nominateMin,confirmMin,oneSidedZ,denominator:String(den),scanned,summary,
    endpoints:rows.reduce((s,r)=>s+r.endpoints,0),labels:rows.reduce((s,r)=>s+r.labels,0)},null,2).slice(0,-2)+',\n  "rows":[\n'+rows.map(x=>'    '+JSON.stringify(x)).join(',\n')+'\n  ]\n}');
}
