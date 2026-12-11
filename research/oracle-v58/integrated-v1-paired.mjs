import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {recommend} from '../../src/logic/oracle/index.js';
import {fairRollStream,applyReroll} from './paired-benchmark.mjs';
import {applyScore,actionId} from './rollout-screen.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {options} from './causal-score-panels.mjs';
import {pickScoring} from './afterstate-score-policy.mjs';
import {pooledPick} from './pooled-score-pick.mjs';
import {makeDeepSolver} from './deep-paired-benchmark.mjs';
import {extendedBoundaryBatchValues,ExactBoundaryLimit} from './boundary-batch-values.mjs';

const [native,batch,startText,countText,mode]=process.argv.slice(2);
assert(mode===undefined||mode==='replication');
const replication=mode==='replication';
const start=Number(startText),count=Number(countText),first=replication?4258841000:4258831000,
  total=replication?128:32,scenario=replication?4237841000:4237831000;
assert(Number.isInteger(start)&&Number.isInteger(count)&&start>=0&&count>0&&start+count<=total);
assert(scenario+64*total<first);
const maxima=[20,25,30,20,28,30,50];
const den=n=>7776n**BigInt(3*n);
const nativeSolve=makeDeepSolver(native,100000,120000);
for(let i=start;i<start+count;i++){
  const seed=first+i,stream=fairRollStream(seed),{guide}=cachedV1Guide(256);
  const solverCache=new Map(),tailCache=new Map(),audit=i===start;
  function deep(p){
    const id=JSON.stringify(p);
    if(!solverCache.has(id)) solverCache.set(id,nativeSolve(p));
    return solverCache.get(id);
  }
  function tail(card,n) {
    const id=JSON.stringify(card);
    if(tailCache.has(id)) return tailCache.get(id);
    const query=mode=>extendedBoundaryBatchValues(batch,[card],n,{mode,cap:250000,timeout:180000});
    let value;
    try {
      const q=query('shared');
      assert.equal(q.denominator,den(n));
      if(audit) assert.deepEqual(query('cold'),q);
      value={lo:q.numerators[0],hi:q.numerators[0],status:'exact'};
    } catch (e) {
      if(!(e instanceof ExactBoundaryLimit)) throw e;
      const ceiling=Object.fromEntries(CATEGORIES.map((c,j)=>[c,card[c].map(v=>v??maxima[j])]));
      value={lo:BigInt(calcTotals(card).totalBig)*den(n),hi:BigInt(calcTotals(ceiling).totalBig)*den(n),status:e.reason};
    }
    tailCache.set(id,value);return value;
  }
  function exactCategory(card,dice,t,v1){
    const choices=options(card,dice);
    const values=choices.map(a=>tail(applyScore(card,dice,a),t-1));
    const j=choices.findIndex(a=>a.category===v1.category);
    assert(j>=0);
    const tops=values.map((_,k)=>k).filter(k=>values.every((v,l)=>k===l||values[k].lo>=v.hi));
    const p=tops.includes(j)?j:tops.find(k=>values[k].lo>values[j].hi)??j;
    return {action:choices[p],kind:values.every(x=>x.status==='exact')?'exact':tops.length?'certified':'fallback'};
  }
  function run(variant) {
    let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    let endpoint=null,decisions=0,exact=0,exactFlip=0;
    const changes=[],fallback=[],window=[];
    for(const [turn,rolls] of stream.entries()) {
      const t=28-turn;
      if(t===7){
        const q=tail(card,7);assert.equal(q.status,'exact');endpoint=String(q.lo);
      }
      let dice=rolls[0],scored=false;
      for(let step=0;step<3;step++){
        const left=2-step,p={scorecard:card,currentDice:dice,turnsRemaining:t,rollsRemaining:left};
        const v=variant==='v1'?recommend(p).actions[0]:guide(p);
        if(audit) assert.equal(actionId(recommend(p).actions[0]),actionId(guide(p)));
        let a=v;
        if(t<=7&&variant!=='v1'){
          decisions++;
          const q=deep(p);
          if(q.status==='EXACT'){
            exact++;
            const orig=q.actions.find(a=>a.id===actionId(v));assert(orig);
            const best=q.actions.reduce((b,c)=>c.lower>b.lower?c:b);
            assert(best.lower>=orig.lower);
            if(best.lower>orig.lower){a=best;exactFlip++;}
          }else fallback.push([t,left,q.status]);
        }else if((variant==='candidate'||variant==='window')&&v.type==='SCORE_NOW'){
          if(variant==='candidate'&&v.smallPoints>0&&t>=22&&t<=24){
            const proposed=pickScoring({scorecard:card,currentDice:dice},v).choice;
            if(proposed.smallPoints>0) a=proposed;
          }
          if(variant==='candidate'&&v.smallPoints>0&&t>=15&&t<=18){
            const positive=options(card,dice).filter(x=>x.score>0);
            if(positive.length>1) a=pooledPick(batch,positive,v,card,dice,t,scenario+64*i+16*(18-t),guide);
          }
          if(t>=8&&t<=10){
            const q=exactCategory(card,dice,t,v);
            a=q.action;window.push([t,q.kind]);
          }
          if(actionId(a)!==actionId(v)) changes.push([t,actionId(v),actionId(a)]);
        }
        if(a.type==='SCORE_NOW'){
          card=applyScore(card,dice,a);scored=true;break;
        }
        assert(left>0&&a.type==='REROLL');
        dice=applyReroll(dice,a.held,rolls[step+1]);
      }
      assert(scored);
    }
    assert(Object.values(card).flat().every(v=>v!==null));
    return {bp:calcTotals(card).totalBig,endpoint,decisions,exact,exactFlip,changes,fallback,window};
  }
  const v1=run('v1'),tail7=run('tail7'),candidate=run('candidate');
  assert.equal(v1.endpoint,tail7.endpoint);
  if(!candidate.changes.length) assert.deepEqual([candidate.bp,candidate.endpoint],[tail7.bp,tail7.endpoint]);
  const window=replication?run('window'):null;
  if(window&&!window.changes.length) assert.deepEqual([window.bp,window.endpoint],[tail7.bp,tail7.endpoint]);
  console.log(JSON.stringify({seed,v1,tail7,candidate,...(window?{window}:{})}));
}
