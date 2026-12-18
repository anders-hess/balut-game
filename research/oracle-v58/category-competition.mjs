import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calculateScore} from '../../src/logic/scoring.js';
import {DIST} from '../../src/logic/oracle/probabilities.js';
import {applyScore} from './rollout-screen.mjs';
import {cardFeatures} from './paired-card-value.mjs';
import {delta,predict,trainRidge} from './afterstate-score-model.mjs';
import {summarize} from './paired-benchmark.mjs';

const read=f=>JSON.parse(readFileSync(f,'utf8'));
const hands=DIST[5].map(({values,prob})=>({
  weight: Math.round(prob*7776), scores:CATEGORIES.map(c=>calculateScore(c,values)??0),
}));
assert.equal(hands.reduce((a,h)=>a+h.weight,0),7776);
const pairs=CATEGORIES.flatMap((_,i)=>CATEGORIES.slice(i+1).map((_,k)=>[i,k+i+1]));
assert.equal(pairs.length,21);
function opportunity(card){
  const access=CATEGORIES.map(c=>{
    const row=card[c], n=row.filter(x=>x===null).length, rule=BIG_POINT_RULES[c];
    if(!n || (rule.type==='filled'&&row.includes(0)))return {weight:0,pace:1};
    const pace=rule.type==='sum'?Math.max(1,(rule.threshold-row.reduce((a,b)=>a+(b??0),0))/n):1;
    return {weight:n/4,pace};
  });
  const marg=Array(7).fill(0), joint=Array(21).fill(0);
  for(const {weight,scores} of hands){
    const value=scores.map((s,i)=>access[i].weight*Math.min(1,s/access[i].pace));
    value.forEach((v,i)=>marg[i]+=weight*v);
    pairs.forEach(([i,j],k)=>joint[k]+=weight*Math.min(value[i],value[j]));
  }
  for(const [k,[i,j]] of pairs.entries())assert(joint[k]<=Math.min(marg[i],marg[j])+1e-8);
  return [marg.map(x=>x/7776),joint.map(x=>x/7776)];
}
const key=c=>JSON.stringify(CATEGORIES.map(k=>[...c[k]].map(x=>x??-1).sort((a,b)=>a-b)));
export function row(r,a,paths){
  const [u,v]=[r.base,a].map(q=>applyScore(r.p.scorecard,r.p.currentDice,q));
  const [m,j]=opportunity(v),[m0,j0]=opportunity(u);
  return {seed:r.seed, key:key(r.p.scorecard), phase:r.phase, dice:r.p.currentDice, base:r.base.category, alt:a.category,
    margin:a.bpiv-r.base.bpiv, label:summarize(paths).mean,
    x:[...delta(cardFeatures(v),cardFeatures(u)),...delta(m,m0)], j:delta(j,j0)};
}
import {pathToFileURL} from 'node:url';
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run();
function run(){
const control=read(process.argv[2]);
const fresh=control.roots.map(r=>row(r,r.alt,r.control.differences));
const keys=new Set(fresh.map(r=>r.key));
const train=read('paired-card-value-train.json').map(r=>row(r,r.other,r.values)).filter(r=>!keys.has(r.key));
assert(fresh.every(r=>!train.some(t=>t.seed===r.seed)));
const fit=joint=>trainRidge(train.map(r=>({x:joint?[...r.x,...r.j]:r.x,y:r.label-r.margin,w:1})),.25);
const [w0,w1]=[fit(false),fit(true)];
const rows=fresh.map(({x,j,key,...r})=>({...r,add:r.margin+predict(w0,x),joint:r.margin+predict(w1,[...x,...j])}));
const report=z=>Object.fromEntries(['add','joint'].map(k=>[k,{
  rmse:Math.sqrt(z.reduce((s,r)=>s+(r[k]-r.label)**2,0)/z.length),
  switches:z.filter(r=>r[k]>.05).length,
  net:summarize(z.map(r=>r[k]>.05?r.label:0)),
  worst:z.filter(r=>r[k]>.05).sort((a,b)=>a.label-b.label)[0]??null,
}]));
console.log(JSON.stringify({train:train.length,coverage:control.counts,groups:Object.fromEntries(['opening','midgame','all'].map(b=>[b,report(rows.filter(r=>b==='all'||r.phase===b))])),rows},null,2));
}
