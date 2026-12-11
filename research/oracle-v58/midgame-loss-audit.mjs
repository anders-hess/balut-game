import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {fairRollStream,summarize} from './paired-benchmark.mjs';
import {applyScore} from './rollout-screen.mjs';
import {stop,options,panel} from './causal-score-panels.mjs';
import {pooledPick} from './pooled-score-pick.mjs';

const binary=process.argv[2], D=7776n**12n, fresh=4030000000;
const studies=['pooled-score-whole-results.json','pooled-score-replication-results.json']
  .map(path=>JSON.parse(readFileSync(new URL(path,import.meta.url))));
const cases=studies.flatMap(study=>['min','max'].map(which=>({study,which,row:study[which]})));
const calc=(a,b)=>Number(b-a)/Number(D);

function run({study,which,row},i) {
  const {seed}=row,index=seed-study.first, stream=fairRollStream(seed);
  const {guide}=cachedV1Guide(256);
  const originalScenario=t=>study.scenarioFirst+index*64+(18-t)*16;
  function play(mode) {
    let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    const snapshots=[],changes=[];
    for(let t=28;t>=5;t--) {
      const {dice,a}=stop(card,t,stream[28-t],guide);
      snapshots[t]={card,dice,a};
      let action=a;
      if(mode!=='v1'&&t>=15&&t<=18&&a.smallPoints>0&&(mode==='all'||!changes.length)) {
        const pos=options(card,dice).filter(x=>x.score>0);
        if(pos.length>1) action=pooledPick(binary,pos,a,card,dice,t,originalScenario(t),guide);
      }
      if(action!==a)changes.push({t,from:a.category,to:action.category});
      card=applyScore(card,dice,action);
    }
    return {card,snapshots,changes};
  }
  const base=play('v1'),model=play('all'),first=play('first');
  assert.deepEqual(model.changes,row.changes);
  assert.deepEqual(first.changes,model.changes.slice(0,1));
  const [a,b,c]=boundaryBatchValues(binary,[base.card,model.card,first.card],4).numerators;
  assert.equal(String(a),row.base);
  assert.equal(String(b),row.model);
  const audit=model.changes.map((change,j)=>{
    const {t,from,to}=change, p=model.snapshots[t], q=base.snapshots[t];
    const candidates=options(p.card,p.dice);
    const cards=[from,to].map(cat=>applyScore(p.card,p.dice,candidates.find(x=>x.category===cat)));
    const value=(start,n)=>{
      const {sums}=panel(binary,{t,cards},start,n,guide);
      return calc(sums[0].strong,sums[1].strong)/n;
    };
    const originalMargin=value(originalScenario(t),16);
    assert(originalMargin>=0.25);
    for(const s of studies)assert(fresh>s.scenarioFirst+s.n*64 && fresh>s.first+s.n);
    const start=fresh+i*1024+j*128;
    const groups=Array.from({length:16},(_,g)=>value(start+g*8,8));
    return {...change,dice:p.dice,card:p.card,originalMargin,
      independent:{start,n:128,...summarize(groups)},
      sameV1DecisionState:JSON.stringify(p.card)===JSON.stringify(q.card)&&
        JSON.stringify(p.dice)===JSON.stringify(q.dice)&&p.a.category===q.a.category};
  });
  return {seed,which,full:calc(a,b),firstOnly:calc(a,c),laterAfterFirst:calc(c,b),audit};
}
const [which]=process.argv.slice(3).map(Number);
const picks=Number.isInteger(which)?[which]:cases.map((_,i)=>i);
console.log(JSON.stringify(picks.map(i=>run(cases[i],i)),null,2));
