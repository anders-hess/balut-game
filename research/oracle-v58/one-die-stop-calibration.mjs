import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {delta,features,predict,trainRidge} from './afterstate-score-model.mjs';

const cfg={windows:[[22,24],[15,18]],tail:7,threshold:.10,lambda:.08,
  trainBase:4259860000,maxScan:8192,nPhase:40,continuationBase:4219900000,paths:4,
  testBase:4259880000,games:1024};
const faces=[1,2,3,4,5,6],den=7776n**BigInt(cfg.tail*3);
const inside=(t,h)=>t>=cfg.windows[h][0]&&t<=cfg.windows[h][1];
const lines=f=>readFileSync(f,'utf8').trim().split('\n').map(JSON.parse);
const numeric=n=>Number(BigInt(n))/Number(den);
const pref=p=>Object.fromEntries(CATEGORIES.map(c=>[c,p[c].slice().sort((x,y)=>(x??-1)-(y??-1))]));
const cardKey=c=>JSON.stringify(pref(c));

function eligible(p,a){return p.rollsRemaining===1&&a.type==='REROLL'&&a.held.length===4;}
function branches(p,a,guide){
  assert(eligible(p,a));
  const stop=guide({...p,rollsRemaining:0});
  assert.equal(stop.type,'SCORE_NOW');
  const alternatives=faces.map(face=>{
    const dice=applyReroll(p.currentDice,a.held,Array(5).fill(face));
    const action=guide({...p,currentDice:dice,rollsRemaining:0});
    assert.equal(action.type,'SCORE_NOW');
    return {face,dice,action};
  });
  return {stop,alternatives};
}
function quantities(p,b){
  const bank=features(applyScore(p.scorecard,p.currentDice,b.stop));
  const xs=b.alternatives.map(q=>delta(bank,features(applyScore(p.scorecard,q.dice,q.action))));
  return {x:bank.map((_,k)=>xs.reduce((s,v)=>s+v[k],0)/6),
    same:b.alternatives.filter(q=>actionId(q.action)===actionId(b.stop)).length,
    score:b.stop.smallPoints};
}
function innovate(stream,t,face){
  return stream.map((r,j)=>j===t?[r[0],r[1],Array(5).fill(face)]:r);
}
function played(seed,guide,decide,observe=()=>{},boundary=cfg.tail){
  const stream=fairRollStream(seed);
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,[null,null,null,null]]));
  for(let turn=0;turn<28-boundary;turn++){
    let currentDice=stream[turn][0];
    for(let j=0;j<3;j++){
      const p={scorecard:card,currentDice,rollsRemaining:2-j,turnsRemaining:28-turn},a=guide(p);
      observe(p,a);
      const b=decide(p,a);
      if(b.type==='SCORE_NOW'){card=applyScore(card,currentDice,b);break;}
      assert(b.type==='REROLL'&&j<2);
      currentDice=applyReroll(currentDice,b.held,stream[turn][j+1]);
    }
  }
  return card;
}
function sample(){
  const {guide}=cachedV1Guide(512),out=[];
  for(const [h,range] of cfg.windows.entries()){
    let hit=0;
    for(let i=0;i<cfg.maxScan&&hit<cfg.nPhase;i++){
      const seed=cfg.trainBase+2*i+h;let root=null;
      played(seed,guide,(_p,a)=>a,(p,a)=>{
        if(!root&&inside(p.turnsRemaining,h)&&eligible(p,a))root={p,a};
      },range[0]-1);
      if(root){out.push({i:out.length,seed,h,...root});hit++;}
    }
    assert.equal(hit,cfg.nPhase);
  }
  return out;
}
function solved(bin,cards,cold=false){
  const table=[...new Map(cards.map(c=>[cardKey(c),c])).entries()];
  const q=boundaryBatchValues(bin,table.map(x=>x[1]),cfg.tail,{mode:cold?'cold':'shared',cap:100000});
  assert.equal(q.denominator,den);
  const keys=new Map(table.map(([k],j)=>[k,q.numerators[j]]));
  return {count:table.length,values:cards.map(c=>keys.get(cardKey(c)))};
}
function label(bin,rootfile,lo,hi){
  const {guide}=cachedV1Guide(512);
  for(const {i,seed,h,p,a} of lines(rootfile).slice(lo,hi)){
    const b=branches(p,a,guide),{x,same,score}=quantities(p,b);
    let sum=0n,count=0;
    for(let j=0;j<cfg.paths;j++){
      const stream=fairRollStream(cfg.continuationBase+16*i+j),turn=28-p.turnsRemaining;
      const bank=suffixBoundary(p,b.stop,stream,cfg.tail,guide);
      const rr=b.alternatives.map(({face})=>suffixBoundary(p,a,innovate(stream,turn,face),cfg.tail,guide));
      const {values,count:n}=solved(bin,[bank,...rr]);
      assert.equal(values.length,7);
      if(i===lo&&j===0)assert.deepEqual(values,solved(bin,[bank,...rr],true).values);
      sum+=6n*values[0]-values.slice(1).reduce((s,v)=>s+v,0n);
      count+=n;
    }
    console.log(JSON.stringify({i,seed,h,t:p.turnsRemaining,x,same,score,sum:String(sum),unique:count}));
  }
}
function fit(files){
  const records=files.flatMap(lines).sort((a,b)=>a.i-b.i);
  assert.equal(records.length,2*cfg.nPhase);
  assert(records.every((r,i)=>r.i===i));assert.equal(new Set(records.map(r=>r.seed)).size,records.length);
  const model=cfg.windows.map((_range,h)=>trainRidge(records.filter(r=>r.h===h).map(r=>({
    x:[1,...r.x],y:numeric(r.sum)/(6*cfg.paths),w:1,
  })),cfg.lambda));
  return {cfg,hash:createHash('sha256').update(records.map(x=>JSON.stringify(x)).join('\n')).digest('hex'),
    model,unique:records.reduce((s,x)=>s+x.unique,0),labelSummary:cfg.windows.map((_,h)=>
      summarize(records.filter(r=>r.h===h).map(r=>numeric(r.sum)/(6*cfg.paths))))};
}
function check(){
  const {guide}=cachedV1Guide();
  const records=sample();
  const {p,a}=records[0]; const b=branches(p,a,guide);
  assert.equal(new Set(b.alternatives.map(q=>q.dice.join(''))).size,6);
  assert(b.alternatives.every(q=>q.dice.filter((v,j)=>v!==p.currentDice[j]).length<=1));
  assert(b.alternatives.some(q=>q.dice.join('')===p.currentDice.join('')));
  const {x}=quantities(p,b);assert(x.every(Number.isFinite));
  console.log('PASS: six physical outcomes, no die replacement outside v1 hold, valid bank');
}
function test(bin,file,lo,hi){
  const fit=JSON.parse(readFileSync(file,'utf8')); assert.deepEqual(fit.cfg,cfg);
  const plain=JSON.parse(readFileSync(new URL('./slot-competition-model.json',import.meta.url)));
  const {guide}=cachedV1Guide(512);
  for(let i=lo;i<hi;i++){
    const seed=cfg.testBase+i,visits=[0,0];
    const control=played(seed,guide,(_p,a)=>a,(p,a)=>{
      for(let h=0;h<2;h++)if(eligible(p,a)&&inside(p.turnsRemaining,h))visits[h]++;
    });
    const variants=cfg.windows.flatMap((_w,h)=>['transfer','calibrated'].map(mode=>{
      const changes=[];
      const replay=visits[h]?played(seed,guide,(p,a)=>{
        if(!eligible(p,a)||!inside(p.turnsRemaining,h))return a;
        const b=branches(p,a,guide),{x,same}=quantities(p,b);
        const estimate=mode==='transfer'?predict(plain.models[h].base,x):predict(fit.model[h],[1,...x]);
        if(estimate<cfg.threshold)return a;
        changes.push({turn:p.turnsRemaining,dice:p.currentDice,hold:a.held,stop:actionId(b.stop),same,estimate});
        return b.stop;
      }):control;
      if(!changes.length)assert.deepEqual(control,replay);
      return {changes,replay};
    }));
    const states=[control,...variants.map(v=>v.replay)];
    const {values,count}=states.every(x=>cardKey(x)===cardKey(control))?{values:Array(5).fill(0n),count:0}:solved(bin,states);
    console.log(JSON.stringify({i,seed,visits,count,arms:variants.map((v,k)=>({changes:v.changes,n:String(values[k+1]-values[0])}))}));
  }
}
function report(files){
  const r=files.flatMap(lines).sort((a,b)=>a.i-b.i);
  assert.equal(r.length,cfg.games);
  r.forEach((v,i)=>{assert.equal(v.i,i);assert.equal(v.seed,cfg.testBase+i);});
  function stats(j,k=-1){
    const gap=v=>BigInt(v.arms[j].n)-(k<0?0n:BigInt(v.arms[k].n));
    const x=r.map(v=>numeric(gap(v)));
    return {...summarize(x),
      wins:x.filter(d=>d>0).length,ties:x.filter(d=>d===0).length,losses:x.filter(d=>d<0).length,
      changeGames:r.filter(v=>k<0?v.arms[j].changes.length:
        JSON.stringify(v.arms[j].changes)!==JSON.stringify(v.arms[k].changes)).length,
      extreme:r.map((v,i)=>({seed:v.seed,gain:x[i],changes:v.arms[j].changes}))
        .filter(z=>z.gain<0).sort((a,b)=>a.gain-b.gain).slice(0,2),
      blocks:Array.from({length:8},(_,b)=>{let n=cfg.games/8;
        return String(r.slice(b*n,(b+1)*n).reduce((s,v)=>s+gap(v),0n));})};
  }
  return {cfg,unique:r.reduce((s,v)=>s+v.count,0),phases:Object.fromEntries(['opening','middle'].map((name,h)=>[name,{
    eligibleGames:r.filter(v=>v.visits[h]>0).length,transfer:stats(2*h),calibrated:stats(2*h+1),incremental:stats(2*h+1,2*h)}]))};
}
const [mode,...a]=process.argv.slice(2);
if(mode==='check')check();
else if(mode==='roots')sample().forEach(x=>console.log(JSON.stringify(x)));
else if(mode==='label')label(a[0],a[1],+a[2],+a[3]);
else if(mode==='fit')console.log(JSON.stringify(fit(a),null,2));
else if(mode==='test')test(a[0],a[1],+a[2],+a[3]);
else if(mode==='report')console.log(JSON.stringify(report(a),null,2));
else throw Error('bad mode');
