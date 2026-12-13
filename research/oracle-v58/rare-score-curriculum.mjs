import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {delta,features,predict,trainRidge} from './afterstate-score-model.mjs';

const cfg={windows:[[22,24],[15,18]],classes:['balut','fullHouse'],rootBase:4259700000,
  maxScan:4096,trainPerCell:20,diceBase:4227020000,paths:8,testBase:4259730000,games:1536,
  tail:7,threshold:.10,lambda:.08};
const den=7776n**BigInt(3*cfg.tail);
const read=p=>readFileSync(p,'utf8').trim().split('\n').map(JSON.parse);
const bp=n=>Number(BigInt(n))/Number(den);
const within=(t,h)=>t>=cfg.windows[h][0]&&t<=cfg.windows[h][1];
function forks(p,a){
  if(a.smallPoints===0)return null;
  const cat=cfg.classes.find(c=>p.scorecard[c].includes(null)&&(calculateScore(c,p.currentDice)??0)>0);
  if(!cat)return null;
  const acts=[a,...CATEGORIES.filter(c=>c!==a.category&&(a.category===cat||c===cat)&&p.scorecard[c].includes(null))
    .map(category=>({type:'SCORE_NOW',category,smallPoints:calculateScore(category,p.currentDice)??0})).filter(x=>x.smallPoints>0)];
  return acts.length>1?{cat,acts}:null;
}
function vectors(p,acts){
  const vectors=acts.map(a=>features(applyScore(p.scorecard,p.currentDice,a)));
  return vectors.map(x=>delta(x,vectors[0]));
}
function replay(seed,guide,decide,observe=()=>{}){
  const stream=fairRollStream(seed);
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,[null,null,null,null]]));
  for(let turn=0;turn<28-cfg.tail;turn++){
    let currentDice=stream[turn][0];
    for(let j=0;j<3;j++){
      const p={scorecard:card,currentDice,rollsRemaining:2-j,turnsRemaining:28-turn},a=guide(p);
      if(a.type==='SCORE_NOW'){
        observe(p,a);
        const b=decide(p,a);
        card=applyScore(card,currentDice,b);
        break;
      }
      assert.equal(a.type,'REROLL');assert(j<2);
      currentDice=applyReroll(currentDice,a.held,stream[turn][j+1]);
    }
  }
  return card;
}
function roots(){
  const {guide}=cachedV1Guide(),out=[];
  for(let h=0;h<2;h++){
    const counts=Object.fromEntries(cfg.classes.map(c=>[c,0]));let scanned=0;
    while(scanned<cfg.maxScan&&Object.values(counts).some(n=>n<cfg.trainPerCell)){
      const seed=cfg.rootBase+2*scanned+h;scanned++;
      let used=false;
      replay(seed,guide,(_p,a)=>a,(p,a)=>{
        if(used||!within(p.turnsRemaining,h))return;
        const f=forks(p,a);
        if(!f||counts[f.cat]>=cfg.trainPerCell)return;
        counts[f.cat]++;used=true;
        out.push({i:out.length,seed,h,p,rare:f.cat,acts:f.acts});
      });
    }
    assert(Object.values(counts).every(n=>n===cfg.trainPerCell),JSON.stringify({h,counts,scanned}));
  }
  return out;
}
function solve(bin,cards,cold=false){
  const r=boundaryBatchValues(bin,cards,cfg.tail,{mode:cold?'cold':'shared',cap:100000});
  assert.equal(r.denominator,den);
  return r.numerators;
}
function label(bin,rootfile,lo,hi){
  const {guide}=cachedV1Guide(512),roots=read(rootfile);
  for(const {i,seed,h,p,rare,acts} of roots.slice(lo,hi)){
    assert(within(p.turnsRemaining,h));
    const sums=acts.map(()=>0n), x=vectors(p,acts);
    const cards=[];
    for(let j=0;j<cfg.paths;j++){
      const stream=fairRollStream(cfg.diceBase+16*i+j);
      for(const a of acts)cards.push(suffixBoundary(p,a,stream,cfg.tail,guide));
    }
    const l=solve(bin,cards);
    if(i===lo)assert.deepEqual(l.slice(0,acts.length),solve(bin,cards.slice(0,acts.length),true));
    l.forEach((v,k)=>{const a=k%acts.length;sums[a]+=v-l[k-a];});
    console.log(JSON.stringify({i,h,seed,t:p.turnsRemaining,rare,actions:acts.map(actionId),x,sums:sums.map(String),endpoints:cards.length}));
  }
}
function fit(files){
  const r=files.flatMap(read).sort((a,b)=>a.i-b.i);
  const n=2*cfg.classes.length*cfg.trainPerCell;
  assert.equal(r.length,n);assert(r.every((x,i)=>x.i===i));assert.equal(new Set(r.map(x=>x.seed)).size,n);
  const stats=[],model=[0,1].map(h=>{
    const rows=[];
    for(const c of cfg.classes){
      const samples=r.filter(v=>v.h===h&&v.rare===c);
      assert.equal(samples.length,cfg.trainPerCell);
      stats.push({h,c,roots:samples.length,firstSeed:samples[0].seed,lastSeed:samples.at(-1).seed,
        contrasts:samples.reduce((n,r)=>n+r.x.length-1,0),
        rareChosenByV1:samples.filter(r=>r.actions[0].startsWith('score:'+c+':')).length});
      for(const s of samples)for(let k=1;k<s.x.length;k++){
        rows.push({x:s.x[k],y:bp(s.sums[k])/cfg.paths,w:1/(s.x.length-1)});
      }
    }
    return trainRidge(rows,cfg.lambda);
  });
  return {cfg,hash:createHash('sha256').update(r.map(x=>JSON.stringify(x)).join('\n')).digest('hex'),
    exactEndpoints:r.reduce((s,x)=>s+x.endpoints,0),stats,model};
}
function move(p,a,f,model){
  if(!f)return a;
  const v=vectors(p,f.acts),g=v.map(x=>predict(model,x));
  const k=g.reduce((best,n,j)=>n>g[best]?j:best,0);
  return g[k]>=cfg.threshold?f.acts[k]:a;
}
const key=c=>JSON.stringify(CATEGORIES.map(cat=>c[cat].slice().sort((x,y)=>(x??-1)-(y??-1))));
function test(bin,file,lo,hi){
  const fit=JSON.parse(readFileSync(file,'utf8'));assert.deepEqual(fit.cfg,cfg);
  const old=JSON.parse(readFileSync(new URL('./slot-competition-model.json',import.meta.url)));
  const {guide}=cachedV1Guide(512);
  for(let i=lo;i<hi;i++){
    const seed=cfg.testBase+i,stops=[0,0],seen=[false,false];
    const v1=replay(seed,guide,(_p,a)=>a,(p,a)=>{
      const h=cfg.windows.findIndex((_w,j)=>within(p.turnsRemaining,j));
      if(h>=0&&forks(p,a)){stops[h]++;seen[h]=true;}
    });
    const variants=[0,1].flatMap(h=>[old.models[h].base,fit.model[h]].map(m=>{
      const changes=[];
      const card=seen[h]?replay(seed,guide,(p,a)=>{
        if(!within(p.turnsRemaining,h))return a;
        const f=forks(p,a),b=move(p,a,f,m);
        if(b!==a){
          assert(a.smallPoints>0&&b.smallPoints>0&&f.acts.includes(b));
          changes.push({turn:p.turnsRemaining,rare:f.cat,dice:p.currentDice,from:actionId(a),to:actionId(b)});
        }
        return b;
      }):v1;
      if(!changes.length)assert.deepEqual(card,v1);
      return {changes,card};
    }));
    const unique=[...new Map([v1,...variants.map(v=>v.card)].map(c=>[key(c),c])).entries()];
    const q=unique.length===1?[0n]:solve(bin,unique.map(x=>x[1]));
    if(i===lo&&unique.length>1)assert.deepEqual(q,solve(bin,unique.map(x=>x[1]),true));
    const values=new Map(unique.map(([k],j)=>[k,q[j]])),base=values.get(key(v1));
    console.log(JSON.stringify({i,seed,stops,solved:unique.length===1?0:unique.length,
      arms:variants.map(v=>({n:String(values.get(key(v.card))-base),changes:v.changes}))}));
  }
}
function report(files){
  const r=files.flatMap(read).sort((a,b)=>a.i-b.i);
  assert.equal(r.length,cfg.games);
  r.forEach((x,i)=>{assert.equal(x.i,i);assert.equal(x.seed,cfg.testBase+i);});
  function stats(j,k=-1){
    const d=r.map(x=>bp(BigInt(x.arms[j].n)-(k<0?0n:BigInt(x.arms[k].n))));
    const differs=x=>k<0?x.arms[j].changes.length:JSON.stringify(x.arms[j].changes)!==JSON.stringify(x.arms[k].changes);
    return {...summarize(d),changedGames:r.filter(differs).length,
      wins:d.filter(x=>x>0).length,ties:d.filter(x=>x===0).length,losses:d.filter(x=>x<0).length,
      worst:r.map((x,i)=>({seed:x.seed,gain:d[i],changes:x.arms[j].changes})).filter(x=>x.gain<0).sort((a,b)=>a.gain-b.gain).slice(0,2),
      blocks:Array.from({length:8},(_,b)=>{const n=cfg.games/8;
        return String(r.slice(b*n,(b+1)*n).reduce((s,x)=>s+BigInt(x.arms[j].n)-(k<0?0n:BigInt(x.arms[k].n)),0n));
      })};
  }
  return {cfg,exactEndpoints:r.reduce((s,x)=>s+x.solved,0),
    phases:Object.fromEntries(['opening','middle'].map((name,h)=>[name,{
      eligibleGames:r.filter(x=>x.stops[h]>0).length,unstratified:stats(h*2),curriculum:stats(h*2+1),incremental:stats(h*2+1,h*2),
    }]))};
}
const [mode,...a]=process.argv.slice(2);
if(mode==='roots')roots().forEach(x=>console.log(JSON.stringify(x)));
else if(mode==='label')label(a[0],a[1],+a[2],+a[3]);
else if(mode==='fit')console.log(JSON.stringify(fit(a),null,2));
else if(mode==='test')test(a[0],a[1],+a[2],+a[3]);
else if(mode==='report')console.log(JSON.stringify(report(a),null,2));
else if(mode==='check'){
  const p={scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,[null,null,null,null]])),currentDice:[4,4,4,4,4],turnsRemaining:24};
  const balut={type:'SCORE_NOW',category:'balut',smallPoints:40},fours={type:'SCORE_NOW',category:'fours',smallPoints:20};
  assert.equal(forks(p,fours).acts[1].category,'balut');assert(forks(p,balut).acts.some(a=>a.category==='fours'));
  assert.equal(forks({...p,scorecard:{...p.scorecard,balut:[0,0,0,0]}},fours),null);
  const fh={...p,currentDice:[3,3,5,5,5]};
  assert.equal(forks(fh,{type:'SCORE_NOW',category:'fives',smallPoints:15}).cat,'fullHouse');
  assert.equal(move(p,fours,forks(p,fours),vectors(p,[fours])[0]),fours);
  console.log('PASS: rare-score eligibility, reverse direction, closed cell, missed threshold retains v1');
}
else throw Error('bad mode');
