import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calculateScore} from '../../src/logic/scoring.js';
import {recommend} from '../../src/logic/oracle/index.js';
import {fairRollStream} from './paired-benchmark.mjs';
import {actionId,applyScore,suffixBoundary} from './rollout-screen.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {options} from './causal-score-panels.mjs';
import {pooledPick} from './pooled-score-pick.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {features,delta,predict} from './afterstate-score-model.mjs';

const [binary,split,from,to]=process.argv.slice(2);
const replication=['replication','parity'].includes(split),fresh=split==='replication';
assert(replication||['train','test'].includes(split));
let artifact;
if(replication){
  const raw=readFileSync(new URL('./direct-midgame-afterstate-model.json',import.meta.url));
  assert.equal(createHash('sha256').update(raw).digest('hex'),'8783962b2f2752198685bb99830c080900caf86c79153fac2e6255d513495bc0');
  artifact=JSON.parse(raw);
}
let checked=false;
assert(Number.isInteger(+from)&&Number.isInteger(+to)&&+from>=0&&+from<+to&&+to<=(fresh?128:64));
const test=split!=='train', rootBase=fresh?4258871000:test?4258862000:4258861000;
const labelBase=fresh?4237931000:test?4237911000:4237901000, proposeBase=fresh?4237941000:4237921000, count=fresh?16:test?12:8;
const D=7776n**21n;
const {guide}=cachedV1Guide(512);

function buildScoreDistributions() {
  return CATEGORIES.map(cat=>{
    const freq=Array(51).fill(0);
    for(let k=0;k<7776;k++) {
      let m=k;
      const dice=Array.from({length:5},()=>{const d=m%6+1;m=Math.floor(m/6);return d;});
      freq[calculateScore(cat,dice)??0]++;
    }
    const pmf=freq.map(x=>x/7776), sums=[[1]];
    for(let j=1;j<=4;j++){
      const last=sums.at(-1), next=Array(last.length+50).fill(0);
      for(let a=0;a<last.length;a++) if(last[a]) pmf.forEach((x,b)=>{next[a+b]+=last[a]*x;});
      assert(Math.abs(next.reduce((a,b)=>a+b,0)-1)<1e-12);
      sums.push(next);
    }
    return {sums,pPositive:1-pmf[0]};
  });
}
const dist=buildScoreDistributions();
function enriched(card,t){
  const lead=features(card);
  const prob=CATEGORIES.map((cat,i)=>{
    const row=card[cat], n=row.filter(v=>v===null).length, rule=BIG_POINT_RULES[cat];
    if(rule.type==='filled') return row.includes(0)?0:dist[i].pPositive**n;
    if(rule.type==='perBalut') return n*dist[i].pPositive;
    const s=row.reduce((a,b)=>a+(b??0),0);
    return dist[i].sums[n].slice(Math.max(0,rule.threshold-s)).reduce((a,b)=>a+b,0);
  });
  return [...lead,...prob,...prob.map(x=>x*(t===15?1:-1))];
}
function label(p,acts,streamStart,coldCheck){
  const sums=acts.map(()=>0n);
  for(let j=0;j<count;j+=4){
    const cards=[];
    for(let k=j;k<Math.min(j+4,count);k++){
      const stream=fairRollStream(streamStart+k);
      acts.forEach(a=>cards.push(suffixBoundary(p,a,stream,7,guide)));
    }
    const q=boundaryBatchValues(binary,cards,7);
    assert.equal(q.denominator,D);
    if(j===0&&coldCheck) assert.deepEqual(boundaryBatchValues(binary,cards,7,{mode:'cold'}),q);
    q.numerators.forEach((x,k)=>{const r=k%acts.length;sums[r]+=x-q.numerators[k-r];});
  }
  return sums.map(String);
}
for(let i=+from;i<+to;i++) {
  const seed=rootBase+i,t=i%2===0?18:15;
  const {p,a}=prefix(seed,guide,t);
  if(i<8) assert.equal(actionId(recommend(p).actions[0]),actionId(a));
  const all=options(p.scorecard,p.currentDice).filter(b=>b.score>0&&actionId(b)!==actionId(a));
  if(a.smallPoints<=0||!all.length){console.log(JSON.stringify({seed,t,eligible:false}));continue;}
  const acts=[a,...all], base=enriched(applyScore(p.scorecard,p.currentDice,a),t);
  const x=acts.map(b=>delta(enriched(applyScore(p.scorecard,p.currentDice,b),t),base));
  const pooled=test?actionId(pooledPick(binary,options(p.scorecard,p.currentDice).filter(b=>b.score>0),a,p.scorecard,p.currentDice,t,proposeBase+32*i,guide)):null;
  if(replication){
    const fit=x.map(v=>predict(artifact.model,v));
    const top=fit.reduce((best,v,j)=>v>fit[best]?j:best,0);
    const direct=fit[top]>=artifact.threshold?top:0;
    const ids=acts.map(actionId),pi=ids.indexOf(pooled);
    assert(pi>=0);
    const selected=[...new Set([0,direct,pi])];
    const cold=selected.length>1&&!checked;
    const sums=selected.length===1?['0']:label(p,selected.map(j=>acts[j]),labelBase+32*i,cold);
    checked ||= cold;
    console.log(JSON.stringify({seed,t,eligible:true,base:ids[0],choice:ids[direct],pooled,
      gap:fit[direct],count,cold,actions: selected.map(j=>ids[j]),sums,
      d:sums[selected.indexOf(direct)],p:sums[selected.indexOf(pi)]}));
    continue;
  }
  const y=label(p,acts,labelBase+32*i,i===+from);
  console.log(JSON.stringify({seed,t,eligible:true,count,acts:acts.map(actionId),pooled,x,y}));
}
