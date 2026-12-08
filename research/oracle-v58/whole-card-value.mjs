import assert from 'node:assert/strict';
import { BIG_POINT_RULES,CATEGORIES } from '../../src/logic/gameConstants.js';
import { calcBonus,calculateScore } from '../../src/logic/scoring.js';
import { DIST,uniqueSubsets } from '../../src/logic/oracle/probabilities.js';

const count=(row)=>row.filter(x=>x!==null).length;
const summarize=row=>({filled:count(row),sum:row.reduce((s,n)=>s+(n??0),0),pos:row.filter(x=>x>0).length});
const key=(f,s,p)=>[f,s,p].join(':');
const add=(m,idx,n=1)=>m.set(idx,(m.get(idx)??0)+n);
const sum=x=>x.reduce((s,n)=>s+n,0);
const sorted=d=>d.slice().sort((a,b)=>a-b).join('');
const roll=DIST[5].map(x=>x.values);
const rollIDs=new Map(roll.map((d,i)=>[d.join(''),i]));
const holdIndices=new Map();
const holdOUT=DIST.slice(0,5).flat().map(({values:h},i)=>{
  holdIndices.set(h.join(''),i);
  return DIST[5-h.length].map(({values,prob})=>[rollIDs.get(sorted([...h,...values])),prob]);
});
const holds=roll.map(d=>uniqueSubsets(d).filter(h=>h.length<5).map(h=>holdIndices.get(h.join(''))));
const holdMean=(x)=>holdOUT.map(v=>v.reduce((s,[j,w])=>s+x[j]*w,0));

export function trainingTable(scoreTraces){
  assert(scoreTraces.length>0);
  const model=Object.fromEntries(CATEGORIES.map(cat=>[cat,{ordinal:new Map(),conditional:new Map()}]));
  for(const trace of scoreTraces)for(const cat of CATEGORIES){
    const row=trace[cat];
    assert(row.length===4&&row.every(s=>Number.isSafeInteger(s)&&s>=0&&s<=50));
    for(let i=0;i<4;i++){
      const before=row.slice(0,i),after=row.slice(i);
      const idx=sum(after)*5+after.filter(x=>x>0).length;
      const stats=[i,sum(before),before.filter(x=>x>0).length];
      for(const [name,k] of [['ordinal',i],['conditional',key(...stats)]]){
        const m=model[cat][name];
        if(!m.has(k))m.set(k,new Map());
        add(m.get(k),idx);
      }
    }
  }
  return model;
}
function forecast(model,cat,profile,smoothing){
  const {filled,sum:earned,pos}=profile;
  if(filled===4)return [{small:0,positive:0,probability:1}];
  const row=model[cat],prior=row.ordinal.get(filled);
  assert(prior);
  const exact=smoothing===null?null:row.conditional.get(key(filled,earned,pos));
  const n=exact?sum([...exact.values()]):0;
  // Dirichlet smoothing toward the per-ordinal distribution. This is
  // an empirical projection, neither an exact value nor a bound.
  const table=new Map(), priorN=sum([...prior.values()]);
  const strength=smoothing??1;
  for(const [id,m] of prior)add(table,id,m/priorN*strength);
  for(const [id,m] of exact??[])add(table,id,m);
  const d=n+strength;
  return [...table].map(([z,p])=>({small:Math.floor(z/5),positive:z%5,probability:p/d}));
}
function projectedCategory(cat,s,dist){
  const r=BIG_POINT_RULES[cat];
  return dist.reduce((v,o)=>{
    let reward=0;
    if(r.type==='sum')reward=Number(s.sum+o.small>=r.threshold)*r.points;
    else if(r.type==='filled')reward=Number(s.pos+o.positive===4)*r.points;
    else reward=(s.pos+o.positive)*r.points;
    return v+o.probability*reward;
  },0);
}
function smallMarginal(rows){
  const m=new Map();
  for(const o of rows)add(m,o.small,o.probability);
  return m;
}
function convolution(a,b){
  const out=new Map();
  for(const [i,p] of a)for(const [j,q] of b)add(out,i+j,p*q);
  return out;
}
export function wholeCardProjection(card,model,smoothing){
  assert(smoothing===null||Number.isFinite(smoothing)&&smoothing>0);
  const profile=CATEGORIES.map(c=>summarize(card[c]));
  const dist=CATEGORIES.map((c,i)=>forecast(model,c,profile[i],smoothing));
  const reward=CATEGORIES.map((c,i)=>projectedCategory(c,profile[i],dist[i]));
  const joint=dist.map(smallMarginal);
  const prefix=[new Map([[0,1]])],suffix=[new Map([[0,1]])];
  for(let i=0;i<CATEGORIES.length;i++){
    prefix.push(convolution(prefix.at(-1),joint[i]));
    suffix.push(convolution(suffix.at(-1),joint[CATEGORIES.length-1-i]));
  }
  const currentSmall=sum(profile.map(x=>x.sum)),categoryScore=sum(reward);
  const cache=CATEGORIES.map(()=>new Map()),others=[];
  return {
    value:categoryScore+[...prefix.at(-1)].reduce((v,[x,p])=>v+p*calcBonus(currentSmall+x),0),
    score(cat,actual){
      const i=CATEGORIES.indexOf(cat),old=profile[i];
      assert(i>=0&&old.filled<4&&Number.isInteger(actual)&&actual>=0);
      if(cache[i].has(actual))return cache[i].get(actual);
      others[i]??=convolution(prefix[i],suffix[CATEGORIES.length-1-i]);
      const updated={filled:old.filled+1,sum:old.sum+actual,pos:old.pos+Number(actual>0)};
      const newDist=forecast(model,cat,updated,smoothing);
      const afterBonus=[...convolution(others[i],smallMarginal(newDist))]
        .reduce((v,[x,p])=>v+p*calcBonus(currentSmall+actual+x),0);
      const q=categoryScore-reward[i]+projectedCategory(cat,updated,newDist)+afterBonus;
      cache[i].set(actual,q);
      return q;
    }
  };
}
export function wholeCardActions(position,model,smoothing){
  const {scorecard,currentDice,rollsRemaining}=position;
  assert([0,1,2].includes(rollsRemaining));
  const p=wholeCardProjection(scorecard,model,smoothing);
  const open=CATEGORIES.filter(cat=>scorecard[cat].includes(null));
  assert(open.length>0);
  const choices=(dice)=>open.map(cat=>{
    const score=calculateScore(cat,dice)??0;
    return {id:'score:'+cat+':'+score,value:p.score(cat,score)};
  });
  const a=choices(currentDice);
  if(rollsRemaining){
    const stops=roll.map(d=>Math.max(...choices(d).map(x=>x.value)));
    let q=holdMean(stops);
    if(rollsRemaining===2)q=holdMean(stops.map((s,i)=>Math.max(s,...holds[i].map(h=>q[h]))));
    for(const held of uniqueSubsets(currentDice).filter(h=>h.length<5)){
      const id='hold:'+Array.from({length:6},(_,i)=>held.filter(n=>n===i+1).length).join('');
      a.push({id,value:q[holdIndices.get(held.join(''))]});
    }
  }
  return a.sort((x,y)=>y.value-x.value);
}
