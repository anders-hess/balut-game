import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore} from '../../src/logic/scoring.js';
import {recommend} from '../../src/logic/oracle/index.js';
import {evaluate} from './action-bellman.mjs';
import {extendedBoundaryBatchValues} from './boundary-batch-values.mjs';
import {reachFirstRoll} from './eight-turn-expectation.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {applyReroll,fairRollStream,summarize} from './paired-benchmark.mjs';
import {actionId,suffixBoundary,suffixScore} from './rollout-screen.mjs';

const cfg={n:128,root:4259371000,propose:2193700000,eval:3193700000,stride:128,nPick:24,nEval:48,margin:.25,tail:7};
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
const load=p=>readFileSync(p,'utf8').trim().split('\n').map(JSON.parse);
const [mode,...args]=process.argv.slice(2);
function root(i,guide){
  const seed=cfg.root+i,turns=i%2===0?16:12;
  const innovations=fairRollStream(seed)[28-turns];
  let p=reachFirstRoll(seed,guide,turns,i%16===0);
  while(guide(p).type==='REROLL'){
    const a=guide(p);assert(p.rollsRemaining>0);
    p={...p,currentDice:applyReroll(p.currentDice,a.held,innovations[3-p.rollsRemaining]),
      rollsRemaining:p.rollsRemaining-1};
  }
  const shown=recommend(p).actions,a=shown[0];
  assert.equal(actionId(a),actionId(guide(p)));
  const visible=new Set(shown.map(actionId));
  const options=CATEGORIES.filter(cat=>p.scorecard[cat].includes(null)).map(category=>({
    type:'SCORE_NOW',category,smallPoints:calculateScore(category,p.currentDice)??0,
  })).filter(c=>c.smallPoints>0);
  const legal=evaluate({...p,lookahead:1});
  assert.deepEqual(options.map(actionId).sort(),legal.actions.filter(x=>x.type!=='REROLL'&&x.score>0).map(x=>x.id).sort());
  const hidden=options.filter(x=>!visible.has(actionId(x))).map(actionId);
  return {p,a,options,hidden,visible,seed,turns,eligible:a.smallPoints>0&&hidden.length>0};
}

if(mode==='measure'){
  const [start,stop]=args.map(Number),{guide}=cachedV1Guide();
  for(let i=start;i<stop;i++){
    const {p,a,options,hidden,visible,seed,turns,eligible}=root(i,guide),id=actionId(a);
    const base={seed,turns,dice:p.currentDice,rolls:p.rollsRemaining,v1:id,hidden};
    if(!eligible){console.log(JSON.stringify({...base,eligible:false}));continue;}
    const pickDice=Array.from({length:cfg.nPick},(_,k)=>fairRollStream(cfg.propose+i*cfg.stride+k));
    const baseline=pickDice.map(d=>suffixScore(p,a,d,guide));
    const score=options.filter(x=>actionId(x)!==id).map(x=>({id:actionId(x),mean:mean(pickDice.map((d,k)=>suffixScore(p,x,d,guide)-baseline[k]))}));
    score.sort((a,b)=>b.mean-a.mean||a.id.localeCompare(b.id));
    const picked=rows=>rows[0]?.mean>=cfg.margin?rows[0].id:id;
    console.log(JSON.stringify({...base,eligible:true,score,shown:picked(score.filter(x=>visible.has(x.id))),all:picked(score)}));
  }
}else if(mode==='audit'){
  const [binary,source,start,stop]=args,rows=load(source),{guide}=cachedV1Guide();
  const changed=rows.filter(r=>r.eligible&&(r.shown!==r.v1||r.all!==r.v1));
  assert.equal(rows.length,cfg.n);
  for(const [j,row] of changed.entries()){
    if(j<Number(start)||j>=Number(stop))continue;
    const i=row.seed-cfg.root;
    const {p,a,options,hidden}=root(i,guide);
    assert.deepEqual(hidden,row.hidden);assert.equal(actionId(a),row.v1);
    const ids=[...new Set([row.v1,row.shown,row.all])];
    const byId=new Map(options.map(x=>[actionId(x),x]));
    const all=ids.map(id=>byId.get(id));assert(all.every(Boolean));
    const cards=[];
    const first=cfg.eval+i*cfg.stride;
    for(let k=0;k<cfg.nEval;k++){
      const dice=fairRollStream(first+k);
      cards.push(...all.map(x=>suffixBoundary(p,x,dice,cfg.tail,guide)));
    }
    const cap=250000;
    const warm=extendedBoundaryBatchValues(binary,cards,cfg.tail,{cap});
    const cold=extendedBoundaryBatchValues(binary,cards.slice(0,all.length*2),cfg.tail,{cap,mode:'cold'});
    assert.deepEqual(warm.numerators.slice(0,cold.numerators.length),cold.numerators);
    assert.equal(warm.denominator,cold.denominator);
    const n=Object.fromEntries(ids.slice(1).map((id,h)=>[id,String(Array.from({length:cfg.nEval},(_,k)=>{
      const off=k*ids.length;return warm.numerators[off+h+1]-warm.numerators[off];
    }).reduce((a,b)=>a+b,0n))]));
    console.log(JSON.stringify({seed:row.seed,first,endpoints:cards.length,cold:cold.numerators.length,n}));
  }
}else{
  const [file,auditFile]=args,rs=load(file);
  assert.equal(rs.length,cfg.n);rs.forEach((r,i)=>{
    assert.equal(r.seed,cfg.root+i);assert.equal(r.turns,i%2===0?16:12);
    if(!r.eligible)return;
    const pick=list=>list[0]?.mean>=cfg.margin?list[0].id:r.v1;
    assert.equal(r.all,pick(r.score));
    assert.equal(r.shown,pick(r.score.filter(x=>!r.hidden.includes(x.id))));
    assert(r.score.every((x,j)=>j===0||r.score[j-1].mean>=x.mean));
  });
  const targets=rs.filter(r=>r.eligible&&(r.all!==r.v1||r.shown!==r.v1));
  const groups=[rs,rs.filter(r=>r.turns===16),rs.filter(r=>r.turns===12)];
  const counts=rows=>({roots:rows.length,eligible:rows.filter(r=>r.eligible).length,
    hasHidden:rows.filter(r=>r.hidden.length).length,shownChanged:rows.filter(r=>r.eligible&&r.shown!==r.v1).length,
    allChanged:rows.filter(r=>r.eligible&&r.all!==r.v1).length,allHidden:rows.filter(r=>r.eligible&&r.hidden.includes(r.all)).length});
  if(mode==='counts'){
    console.log(JSON.stringify({cfg,counts:groups.map(counts),changed:targets.length},null,2));
  }else{
    assert.equal(mode,'report');
    const audit=load(auditFile);
    assert.deepEqual(audit.map(r=>r.seed),targets.map(r=>r.seed));
    const bySeed=new Map(audit.map(r=>[r.seed,r.n]));
    const gain=(r,id)=>{
      if(!r.eligible||r[id]===r.v1)return 0;
      const n=bySeed.get(r.seed)[r[id]];
      assert.equal(typeof n,'string');
      return Number(BigInt(n))/Number(BigInt(cfg.nEval)*7776n**21n);
    };
    const stats=rows=>({...counts(rows),visibleVsV1:summarize(rows.map(r=>gain(r,'shown'))),
      allVsV1:summarize(rows.map(r=>gain(r,'all'))),allVsVisible:summarize(rows.map(r=>gain(r,'all')-gain(r,'shown'))),
      hiddenChoices:rows.filter(r=>r.eligible&&r.hidden.includes(r.all)).map(r=>({seed:r.seed,v1:r.v1,choice:r.all,
        dice:r.dice,shown:r.shown,predicted:r.score.find(x=>x.id===r.all).mean,estimated:gain(r,'all')}))});
    console.log(JSON.stringify({cfg,groups:groups.map(stats),endpoints:audit.reduce((a,r)=>a+r.endpoints,0),cold:audit.reduce((a,r)=>a+r.cold,0)},null,2));
  }
}
