import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore} from '../../src/logic/scoring.js';
import {recommend} from '../../src/logic/oracle/index.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {fairRollStream,applyReroll,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {delta,features,predict,trainRidge} from './afterstate-score-model.mjs';
import {competition,selfTest} from './slot-competition.mjs';

const cfg={windows:[[22,24],[15,18]],trainBase:4259550000,diceBase:4226960000,testBase:4259560000,
  trainPerPhase:96,pairs:6,games:512,tail:7,threshold:.10,lambda:.08};
const den=7776n**BigInt(3*cfg.tail);
const raw=p=>readFileSync(p,'utf8').trim().split('\n').map(JSON.parse);
const points=n=>Number(BigInt(n))/Number(den);
const phase=i=>i%2;
function actions(p,a){
  if(a.smallPoints===0)return [a];
  return [a,...CATEGORIES.filter(c=>c!==a.category&&p.scorecard[c].includes(null)).map(category=>({
    type:'SCORE_NOW',category,smallPoints:calculateScore(category,p.currentDice)??0,
  })).filter(b=>b.smallPoints>0)];
}
function vectors(p,acts){
  const cards=acts.map(a=>applyScore(p.scorecard,p.currentDice,a));
  const f=cards.map(features),z=cards.map(competition);
  return f.map((x,i)=>({x:delta(x,f[0]),z:delta(z[i],z[0])}));
}
function scores(bin,cards,cold=false){
  const r=boundaryBatchValues(bin,cards,cfg.tail,{mode:cold?'cold':'shared',cap:100000});
  assert.equal(r.denominator,den);
  return r.numerators;
}
function train(bin,lo,hi){
  const {guide}=cachedV1Guide(512);
  for(let i=lo;i<hi;i++){
    const seed=cfg.trainBase+i,h=phase(i),[l,r]=cfg.windows[h],t=l+Math.floor(i/2)%(r-l+1);
    const {p,a}=prefix(seed,guide,t);
    if(i<8)assert.equal(actionId(recommend(p).actions[0]),actionId(a));
    const acts=actions(p,a),v=vectors(p,acts),n=acts.map(()=>0n);
    let endpoints=0;
    if(acts.length>1){
      for(let j=0;j<cfg.pairs;j+=2){
        const cards=[j,j+1].flatMap(k=>acts.map(b=>suffixBoundary(p,b,fairRollStream(cfg.diceBase+16*i+k),cfg.tail,guide)));
        const solved=scores(bin,cards);
        if(i===2&&j===0)assert.deepEqual(solved,scores(bin,cards,true));
        for(let l=0;l<solved.length;l++){
          const a=l%acts.length;n[a]+=solved[l]-solved[l-a];
        }
        endpoints+=cards.length;
      }
    }
    console.log(JSON.stringify({i,seed,t,h,v,n:n.map(String),endpoints}));
  }
}
function fit(files){
  const all=files.flatMap(raw).sort((a,b)=>a.i-b.i);
  assert.equal(all.length,2*cfg.trainPerPhase);
  all.forEach((r,i)=>{assert.equal(r.i,i);assert.equal(r.h,phase(i));assert.equal(r.seed,cfg.trainBase+i);});
  return {cfg,trainingHash:createHash('sha256').update(all.map(r=>JSON.stringify(r)).join('\n')).digest('hex'),
    endpoints:all.reduce((s,r)=>s+r.endpoints,0),models:[0,1].map(h=>{
      const group=all.filter(r=>r.h===h&&r.v.length>1),base=[],expanded=[];
      for(const row of group)for(let k=1;k<row.v.length;k++){
        const {x,z}=row.v[k],y=points(row.n[k])/cfg.pairs,w=1/(row.v.length-1);
        base.push({x,y,w});expanded.push({x:[...x,...z],y,w});
      }
      return {usableRoots:group.length,contrasts:base.length,base:trainRidge(base,cfg.lambda),full:trainRidge(expanded,cfg.lambda)};
    })};
}
function select(p,a,model,method){
  const acts=actions(p,a);
  if(acts.length===1)return a;
  const v=vectors(p,acts);
  let best=0,bestGap=0;
  for(let k=1;k<acts.length;k++){
    const {x,z}=v[k],g=predict(model[method],method==='base'?x:[...x,...z]);
    if(g>bestGap){best=k;bestGap=g;}
  }
  return bestGap>=cfg.threshold?acts[best]:a;
}
function episode(seed,guide,phase=-1,method=null,model=null){
  const stream=fairRollStream(seed),changes=[];
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,[null,null,null,null]]));
  for(let t=0;t<28-cfg.tail;t++){
    let currentDice=stream[t][0];
    const turnsRemaining=28-t;
    for(let j=0;j<3;j++){
      const p={scorecard:card,currentDice,rollsRemaining:2-j,turnsRemaining};
      const a=guide(p);
      if(a.type==='SCORE_NOW'){
        const candidate=phase>=0&&turnsRemaining>=cfg.windows[phase][0]&&turnsRemaining<=cfg.windows[phase][1]
          ?select(p,a,model,method):a;
        if(candidate!==a){
          assert(candidate.smallPoints>0&&a.smallPoints>0);
          changes.push({turnsRemaining,dice:currentDice,v1:actionId(a),candidate:actionId(candidate)});
        }
        card=applyScore(card,currentDice,candidate);
        break;
      }
      assert.equal(a.type,'REROLL');assert(j<2);
      currentDice=applyReroll(currentDice,a.held,stream[t][j+1]);
    }
  }
  return {card,changes};
}
const key=c=>JSON.stringify(CATEGORIES.map(cat=>c[cat].slice().sort((x,y)=>(x??-1)-(y??-1))));
function test(bin,lo,hi,modelFile){
  const m=JSON.parse(readFileSync(modelFile,'utf8'));assert.deepEqual(m.cfg,cfg);
  const {guide}=cachedV1Guide(512);
  for(let i=lo;i<hi;i++){
    const seed=cfg.testBase+i,v1=episode(seed,guide);
    const arms=m.models.flatMap((model,h)=>['base','full'].map(method=>episode(seed,guide,h,method,model)));
    const episodes=[v1,...arms];
    for(const a of arms)if(!a.changes.length)assert.deepEqual(a.card,v1.card);
    const uniq=[...new Map(episodes.map(a=>[key(a.card),a.card])).entries()];
    const solved=uniq.length===1?[0n]:scores(bin,uniq.map(x=>x[1]));
    if(i===0&&uniq.length>1)assert.deepEqual(solved,scores(bin,uniq.map(x=>x[1]),true));
    const byKey=new Map(uniq.map(([k],j)=>[k,solved[j]]));
    const control=byKey.get(key(v1.card));
    console.log(JSON.stringify({i,seed,solves:uniq.length===1?0:uniq.length,arms:arms.map(a=>({
      n:String(byKey.get(key(a.card))-control),changes:a.changes}))}));
  }
}
function report(files){
  const all=files.flatMap(raw).sort((a,b)=>a.i-b.i);
  assert.equal(all.length,cfg.games);
  all.forEach((a,i)=>{assert.equal(a.i,i);assert.equal(a.seed,cfg.testBase+i);});
  function stats(j,k=-1){
    const d=all.map(r=>points(BigInt(r.arms[j].n)-(k<0?0n:BigInt(r.arms[k].n))));
    const wrong=all.map((row,i)=>({seed:row.seed,delta:d[i],changes:row.arms[j].changes,comparison:k<0?undefined:row.arms[k].changes}))
      .filter(x=>x.delta<0).sort((a,b)=>a.delta-b.delta).slice(0,3);
    return {...summarize(d),wins:d.filter(x=>x>0).length,ties:d.filter(x=>x===0).length,losses:d.filter(x=>x<0).length,
      changedGames:all.filter(r=>k<0?r.arms[j].changes.length:JSON.stringify(r.arms[j].changes)!==JSON.stringify(r.arms[k].changes)).length,
      worst:wrong};
  }
  return {cfg,solves:all.reduce((s,r)=>s+r.solves,0),
    opening:{plain:stats(0),competition:stats(1),incremental:stats(1,0)},
    middle:{plain:stats(2),competition:stats(3),incremental:stats(3,2)},
    blocks:Array.from({length:8},(_,b)=>({first:cfg.testBase+b*64,sums:[0,1,2,3].map(j=>
      String(all.slice(b*64,b*64+64).reduce((s,r)=>s+BigInt(r.arms[j].n),0n)))})),
  };
}
const [mode,...args]=process.argv.slice(2);
if(mode==='check')selfTest();
else if(mode==='train')train(args[0],+args[1],+args[2]);
else if(mode==='test')test(args[0],+args[1],+args[2],args[3]);
else if(mode==='fit')console.log(JSON.stringify(fit(args),null,2));
else if(mode==='report')console.log(JSON.stringify(report(args),null,2));
else throw Error('unknown mode');
