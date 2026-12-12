import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calculateScore } from '../../src/logic/scoring.js';
import { DIST,uniqueSubsets } from '../../src/logic/oracle/probabilities.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { boundaryBatchValues } from './boundary-batch-values.mjs';
import { features } from './distill-hold-features.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { actionId,applyScore,suffixBoundary } from './rollout-screen.mjs';
import { applyReroll,fairRollStream,summarize } from './paired-benchmark.mjs';

const config={phases:[8,16,24],nPerPhase:48,seed:4259041000,diceSeed:4240211000,pairs:24,tail:7};
const D=7776n,T=D**21n, HT=D*T;
const archived=JSON.parse(readFileSync(new URL('./exact-hold-distillation-results.json',import.meta.url)));
const model=archived.models[1];
assert.equal(model.weights.length,31);assert.equal(model.margin,.05);
const key=d=>d.slice().sort((a,b)=>a-b).join('');
const rolls=DIST[5].map(x=>x.values);
const idx=new Map(rolls.map((d,i)=>[key(d),i]));
const {guide}=cachedV1Guide(512);
const read=p=>readFileSync(p,'utf8').trimEnd().split('\n').map(JSON.parse);
const [mode,...args]=process.argv.slice(2);
const tFor=i=>config.phases[Math.floor(i/config.nPerPhase)];

function position(seed,t){
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const stream=fairRollStream(seed);
  for(let turn=0;turn<=28-t;turn++){
    let dice=stream[turn][0];
    for(let j=0;j<3;j++){
      const p={scorecard:card,currentDice:dice,turnsRemaining:28-turn,rollsRemaining:2-j};
      const a=guide(p);
      if(turn===28-t&&j===1)return a.type==='REROLL'?{p,a}:null;
      if(a.type==='SCORE_NOW'){if(turn===28-t)return null;card=applyScore(card,dice,a);break;}
      dice=applyReroll(dice,a.held,stream[turn][j+1]);
    }
  }
  throw Error('missing target turn');
}
function nominate(p,a){
  const card=p.scorecard;
  const open=CATEGORIES.filter(c=>card[c].includes(null));
  const base=actionId(a), holds=uniqueSubsets(p.currentDice).filter(h=>h.length<5)
    .map(held=>({type:'REROLL',held}));
  const ref=holds.findIndex(h=>actionId(h)===base);assert(ref>=0);
  const scoreIds=new Map(), actions=[], vectors=[];
  function aid(c,d){
    const sc=calculateScore(c,d)??0;
    const id='score:'+c+':'+sc;
    if(!scoreIds.has(id)){
      const a={type:'SCORE_NOW',category:c,score:sc};
      scoreIds.set(id,actions.length);actions.push({a,d});
      vectors.push(features(card,c,sc).reduce((s,v,j)=>s+v*model.weights[j],0));
    }
    return scoreIds.get(id);
  }
  const eligible=rolls.map(d=>open.map(c=>aid(c,d)));
  const forced=rolls.map(d=>{
    const v=guide({...p,currentDice:d,rollsRemaining:0});
    const i=aid(v.category,d);assert.equal(actionId(v),actionId(actions[i].a));return i;
  });
  const weights=holds.map(h=>{
    const w=DIST[5-h.held.length].map(({values,prob})=>[idx.get(key([...h.held,...values])),Math.round(prob*Number(D))]);
    assert(w.every(([j,n])=>j!==undefined&&n>0));
    assert.equal(w.reduce((s,[,n])=>s+n,0),Number(D));return w;
  });
  const ceilings=eligible.map(choices=>Math.max(...choices.map(k=>vectors[k])));
  const align=forced.map(i=>vectors[i]);
  function pick(v){
    const q=weights.map(w=>w.reduce((s,[j,n])=>s+v[j]*n/Number(D),0));
    const i=q.reduce((best,n,j)=>n>q[best]?j:best,0);
    return q[i]-q[ref]>=model.margin?i:ref;
  }
  return {holds,ref,original:pick(ceilings),aligned:pick(align),actions,eligible,forced,weights};
}

export {position,nominate,guide};
if (import.meta.main) {
if(mode==='parity'){
  const prior=JSON.parse(readFileSync(new URL('./eight-transfer-results.json',import.meta.url)));
  assert.deepEqual(prior.models[1].weights,model.weights);
  assert.equal(prior.models[1].margin,model.margin);
  for(const old of prior.models[1].rows){
    const x=position(old.seed,8);assert(x);
    assert.deepEqual(x.p.currentDice,old.dice);
    const z=nominate(x.p,x.a);
    assert.equal(key(z.holds[z.ref].held),old.base);
    assert.equal(key(z.holds[z.original].held),old.pick);
  }
  console.log('Reproduced all '+prior.models[1].rows.length+' archived choices');
}else if(mode==='measure'){
  const [binary,begin,end]=args;let checked=false;
  for(let i=+begin;i<+end;i++){
    const seed=config.seed+i,t=tFor(i),root=position(seed,t);
    if(!root){console.log(JSON.stringify({seed,t,eligible:false}));continue;}
    const {p,a}=root;assert.equal(actionId(recommend(p).actions[0]),actionId(a));
    const z=nominate(p,a);
    const methods={original:z.original,aligned:z.aligned};
    const row={seed,t,eligible:true,base:actionId(a),choices:Object.fromEntries(
      Object.entries(methods).map(([m,k])=>[m,actionId(z.holds[k])])),n:{original:'0',aligned:'0'},exact:0,cold:0};
    const s=[...new Set([z.ref,z.original,z.aligned])];
    if(s.length>1&&t===8){
      const cards=z.actions.map(({a,d})=>applyScore(p.scorecard,d,a));
      const q=boundaryBatchValues(binary,cards,7);assert.equal(q.denominator,T);
      if(!checked){
        assert.deepEqual(boundaryBatchValues(binary,cards,7,{mode:'cold'}),q);
        row.cold=cards.length;checked=true;
      }
      const weighted=(k,byRoll)=>z.weights[k].reduce((sum,[j,n])=>sum+byRoll[j]*BigInt(n),0n);
      // Expected values for both final-roll category policies, same optimal
      // seven-turn continuation. Only the V1 scoring result is primary.
      const fixed=z.forced.map(j=>q.numerators[j]);
      const best=z.eligible.map(js=>js.reduce((max,j)=>q.numerators[j]>max?q.numerators[j]:max,q.numerators[js[0]]));
      const paired=(k,arr)=>String(weighted(k,arr)-weighted(z.ref,arr));
      row.n=Object.fromEntries(Object.entries(methods).map(([m,k])=>[m,paired(k,fixed)]));
      row.optimalScoring=Object.fromEntries(Object.entries(methods).map(([m,k])=>[m,paired(k,best)]));
      row.exact=cards.length;
    }else if(s.length>1){
      const acc=Array(z.holds.length).fill(0n);
      for(let j=0;j<config.pairs;j+=4){
        const cards=[];
        for(let l=j;l<j+4;l++){
          const stream=fairRollStream(config.diceSeed+i*32+l);
          s.forEach(k=>cards.push(suffixBoundary(p,z.holds[k],stream,7,guide)));
        }
        const q=boundaryBatchValues(binary,cards,7);assert.equal(q.denominator,T);
        if(!checked){
          assert.deepEqual(boundaryBatchValues(binary,cards,7,{mode:'cold'}),q);
          row.cold=cards.length;checked=true;
        }
        q.numerators.forEach((v,k)=>{const a=k%s.length;acc[s[a]]+=v-q.numerators[k-a];});
        row.exact+=cards.length;
      }
      row.n=Object.fromEntries(Object.entries(methods).map(([m,k])=>[m,String(acc[k])]));
    }
    console.log(JSON.stringify(row));
  }
}else{
  assert.equal(mode,'report');
  const rs=read(args[0]);assert.equal(rs.length,config.phases.length*config.nPerPhase);
  rs.forEach((r,i)=>{assert.equal(r.seed,config.seed+i);assert.equal(r.t,tFor(i));});
  const out={config,exact:rs.reduce((s,r)=>s+(r.exact??0),0),cold:rs.reduce((s,r)=>s+(r.cold??0),0)};
  const bp=(r,m,f)=>Number(BigInt(r[f]?.[m]??0))/Number(r.t===8?HT:T*BigInt(config.pairs));
  for(const t of config.phases){
    const rr=rs.filter(r=>r.t===t), e=rr.filter(r=>r.eligible);
    const f=m=>({...summarize(rr.map(r=>bp(r,m,'n'))),changed:e.filter(r=>r.choices[m]!==r.base).length});
    out[t]={eligible:e.length,exact:e.reduce((s,r)=>s+r.exact,0),original:f('original'),aligned:f('aligned'),
      alignedMinusOriginal:summarize(rr.map(r=>bp(r,'aligned','n')-bp(r,'original','n')))};
    if(t===8)out[t].optimalCategory=Object.fromEntries(['original','aligned'].map(m=>
      [m,summarize(rr.map(r=>bp(r,m,'optimalScoring')))]));
  }
  console.log(JSON.stringify(out,null,2));
}

}
