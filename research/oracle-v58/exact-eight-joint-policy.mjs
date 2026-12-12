import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore} from '../../src/logic/scoring.js';
import {DIST,uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {recommend} from '../../src/logic/oracle/index.js';
import {nativeProbe} from './native-tail-probe.mjs';
import {boundaryBatchValues,extendedBoundaryBatchValues} from './boundary-batch-values.mjs';
import {guide} from './forced-category-hold-transfer.mjs';
import {actionId,applyScore} from './rollout-screen.mjs';
import {applyReroll,fairRollStream,summarize} from './paired-benchmark.mjs';

const cfg={n:72,seed:4259131000,t:8,tail:7};
const D=7776n,T=D**21n,den=D*T;
const rolls=DIST[5].map(x=>x.values), key=d=>d.slice().sort((a,b)=>a-b).join('');
const idx=new Map(rolls.map((d,i)=>[key(d),i]));
const variants=['V1','category','hold','categoryHold','timing','categoryTiming','holdTiming','joint'];
const mx=a=>a.reduce((b,v)=>v>b?v:b);
const pop=x=>[1,2,4].filter(i=>x&i).length;
function root(seed,includeFirstBank=false,horizon=cfg.t){
  assert([8,9].includes(horizon));
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const stream=fairRollStream(seed);
  for(let turn=0;turn<=28-horizon;turn++){
    let dice=stream[turn][0];
    for(let j=0;j<3;j++){
      const p={scorecard:card,currentDice:dice,turnsRemaining:28-turn,rollsRemaining:2-j};
      const a=guide(p);
      if(turn===28-horizon&&j===1)return {p,a};
      if(a.type==='SCORE_NOW'){
        if(turn===28-horizon)return includeFirstBank?{p,a}:null;
        card=applyScore(card,dice,a);break;
      }
      dice=applyReroll(dice,a.held,stream[turn][j+1]);
    }
  }
  throw Error('missing target turn');
}
function solve(bin,{p,a},audit,rootBin,withPlan=false){
  const tail=p.turnsRemaining-1;
  assert([7,8].includes(tail));
  const expectedDenominator=D**BigInt(3*tail), rootDenominator=D*expectedDenominator;
  const batchValues=tail===7
    ? opts=>boundaryBatchValues(bin,cards,tail,opts)
    : opts=>extendedBoundaryBatchValues(bin,cards,tail,{cap:250000,timeout:180000,...opts});
  assert.equal(actionId(recommend(p).actions[0]),actionId(a));
  const open=CATEGORIES.filter(c=>p.scorecard[c].includes(null));
  const cards=[],scoring=[],byId=new Map();
  function add(c,d){
    const sc=calculateScore(c,d)??0,id='score:'+c+':'+sc;
    if(!byId.has(id)){
      byId.set(id,cards.length);
      const score={type:'SCORE_NOW',category:c,score:sc};
      scoring.push(score);
      cards.push(applyScore(p.scorecard,d,score));
    }
    return byId.get(id);
  }
  const eligible=rolls.map(d=>open.map(c=>add(c,d)));
  const forced=rolls.map(d=>{
    const v=guide({...p,currentDice:d,rollsRemaining:0});
    if(audit)assert.equal(actionId(v),actionId(recommend({...p,currentDice:d,rollsRemaining:0}).actions[0]));
    return add(v.category,d);
  });
  const result=batchValues();
  assert.equal(result.denominator,expectedDenominator);
  if(audit)assert.deepEqual(batchValues({mode:'cold'}),result);
  const q=result.numerators;
  const vals=[forced.map(i=>q[i]),eligible.map(ids=>mx(ids.map(i=>q[i])))];
  const holds=uniqueSubsets(p.currentDice).filter(h=>h.length<5);
  const v1Hold=guide(p,{rerollOnly:true});
  const h0=holds.findIndex(h=>actionId({type:'REROLL',held:h})===actionId(v1Hold));assert(h0>=0);
  const stopped=a.type==='SCORE_NOW';
  if(!stopped)assert.equal(actionId(a),actionId(v1Hold));
  else assert.equal(add(a.category,p.currentDice),forced[idx.get(key(p.currentDice))]);
  const weights=holds.map(h=>{
    const w=DIST[5-h.length].map(({values,prob})=>[idx.get(key([...h,...values])),BigInt(Math.round(prob*Number(D)))]);
    assert(w.every(([j,n])=>j!==undefined&&n>0n));assert.equal(w.reduce((s,[,n])=>s+n,0n),D);
    return w;
  });
  const R=vals.map(v=>weights.map(w=>w.reduce((s,[j,n])=>s+n*v[j],0n)));
  const B=vals.map(v=>v[idx.get(key(p.currentDice))]*D);
  if(audit){
    // Independent ordered-dice enumeration, without the multiset weights.
    for(const [i,h] of holds.entries()){
      function visit(arr,n,v){
        if(!n)return v[idx.get(key(arr))];
        let s=0n;for(let d=1;d<=6;d++)s+=visit([...arr,d],n-1,v);return s;
      }
      for(let c=0;c<2;c++)assert.equal(visit(h,5-h.length,vals[c])*6n**BigInt(h.length),R[c][i]);
    }
  }
  const Q=variants.map((_,m)=>{
    const c=m&1,h=Boolean(m&2),t=Boolean(m&4);
    const roll=h?mx(R[c]):R[c][h0],bank=B[c];
    return t?mx([roll,bank]):stopped?bank:roll;
  });
  for(let m=0;m<8;m++)for(let b=1;b<=4;b*=2)if(!(m&b))assert(Q[m|b]>=Q[m]);
  if(!stopped)assert.equal(Q[0],R[0][h0]);
  else assert.equal(Q[0],B[0]);
  let nativeChecks=0;
  if(rootBin){
    const ref=nativeProbe(rootBin,p,250000,30000,{maxTurns:10});
    assert.equal(ref.status,'SOLVED_INTEGER');
    assert.equal(ref.denominator,rootDenominator);
    const expected=Object.fromEntries([
      ...open.map(c=>['score:'+c+':'+(calculateScore(c,p.currentDice)??0),q[add(c,p.currentDice)]*D]),
      ...holds.map((h,i)=>[actionId({type:'REROLL',held:h}),R[1][i]]),
    ]);
    assert.deepEqual(ref.actions,expected);
    assert.equal(Q[7],mx(Object.values(expected)));nativeChecks=Object.keys(expected).length;
  }
  const bestR=mx(R[1]);
  if(withPlan){
    const bestIds=(ids,value,v1)=>ids.slice().sort((i,j)=>actionId(value(i)).localeCompare(actionId(value(j))))
      .sort((i,j)=>Number(j===v1)-Number(i===v1));
    const bestScore=i=>{
      const ids=eligible[i].filter(j=>q[j]===vals[1][i]);
      return scoring[bestIds(ids,j=>scoring[j],forced[i])[0]];
    };
    const rollActions=holds.map(held=>({type:'REROLL',held}));
    const ids=rollActions.flatMap((_,i)=>R[1][i]===bestR?[i]:[]);
    const bestHold=rollActions[bestIds(ids,i=>rollActions[i],h0)[0]];
    const bestBank=bestScore(idx.get(key(p.currentDice)));
    const jointAction=bestR>B[1]||bestR===B[1]&&!stopped?bestHold:bestBank;
    return {gain:Q.map(v=>v-Q[0]),baseValue:Q[0],jointAction,bestBank,
      chooseScore:d=>bestScore(idx.get(key(d))),resolved:cards.length,cold:audit?cards.length:0};
  }
  return {stopped,dice:p.currentDice,baseline:actionId(a),
    exactTiming:bestR>B[1]?'roll':bestR<B[1]?'bank':'tie',
    n:cards.length,cold:audit?cards.length:0,...(rootBin?{nativeChecks}:{}),d:Q.map(v=>String(v-Q[0]))};
}

export {root,solve};
if(import.meta.main){
const [mode,...args]=process.argv.slice(2);
if(mode==='audit-native'){
  const [bin,rootBin]=args;let roots=0,actions=0;
  for(let i=0;i<cfg.n&&roots<4;i++){
    const x=root(cfg.seed+i);if(!x)continue;
    actions+=solve(bin,x,false,rootBin).nativeChecks;roots++;
  }
  assert.equal(roots,4);console.log(JSON.stringify({roots,actions}));
}else if(mode==='measure'){
  const [bin,start,stop]=args;let audited=false;
  for(let i=+start;i<+stop;i++){
    const seed=cfg.seed+i,x=root(seed);
    console.log(JSON.stringify(x?{seed,...solve(bin,x,!audited)}:{seed,skip:true}));if(x)audited=true;
  }
}else{
  assert.equal(mode,'report');
  const rs=readFileSync(args[0],'utf8').trimEnd().split('\n').map(JSON.parse);
  assert.equal(rs.length,cfg.n);rs.forEach((r,i)=>assert.equal(r.seed,cfg.seed+i));
  const e=rs.filter(r=>!r.skip),bp=(n,d=den)=>Number(n)/Number(d);
  const out={cfg,reached:e.length,stopped:e.filter(r=>r.stopped).length,
    n:e.reduce((s,r)=>s+r.n,0),cold:e.reduce((s,r)=>s+r.cold,0)};
  const V=r=>r.d?.map(BigInt)??Array(8).fill(0n);
  function desc(rows,f){const xs=rows.map(r=>bp(f(V(r))));return {...summarize(xs),positive:xs.filter(x=>x>0).length,negative:xs.filter(x=>x<0).length};}
  out.variants=Object.fromEntries(variants.slice(1).map((name,i)=>[name,desc(rs,v=>v[i+1])]));
  out.byV1Timing=Object.fromEntries([false,true].map(stop=>{
    const rows=e.filter(r=>r.stopped===stop);
    return [stop?'bank':'roll',{n:rows.length,joint:desc(rows,v=>v[7]),category:desc(rows,v=>v[1]),
      hold:desc(rows,v=>v[2]),timing:desc(rows,v=>v[4]),strictJointTimingSwitch:
        rows.filter(r=>r.exactTiming===(stop?'roll':'bank')).length}];
  }));
  function interaction(v,mask){
    let n=0n;
    for(let a=0;a<8;a++)if((a&mask)===a)n+=(pop(mask^a)%2?-1n:1n)*v[a];
    return n;
  }
  out.interactions=Object.fromEntries([3,5,6,7].map(m=>[variants[m],desc(rs,v=>interaction(v,m))]));
  function share(v,b){
    let sum=0n;
    for(let m=0;m<8;m++)if(!(m&b))sum+=BigInt(pop(m)===1?1:2)*(v[m|b]-v[m]);
    return sum;
  }
  for(const r of rs){const v=V(r);assert.equal([1,2,4].reduce((s,b)=>s+share(v,b),0n),6n*v[7]);}
  out.shapley=Object.fromEntries([1,2,4].map(b=>[variants[b],summarize(rs.map(r=>bp(share(V(r),b),6n*den)))]));
  console.log(JSON.stringify(out,null,2));
}
}
