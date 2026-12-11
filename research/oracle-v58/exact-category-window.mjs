import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore,calcTotals} from '../../src/logic/scoring.js';
import {recommend} from '../../src/logic/oracle/index.js';
import {applyScore} from './rollout-screen.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll} from './paired-benchmark.mjs';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {extendedBoundaryBatchValues,ExactBoundaryLimit} from './boundary-batch-values.mjs';

const [binary,startText,countText,mode]=process.argv.slice(2);
const start=Number(startText),count=Number(countText),first=mode==='replication'?4258821000:4258811000,total=mode==='replication'?128:64;
assert(Number.isInteger(start)&&Number.isInteger(count)&&start>=0&&count>0&&start+count<=total);
const maxima=[20,25,30,20,28,30,50];
const key=card=>JSON.stringify(card);
const denominator=n=>7776n**BigInt(3*n);

function stopAt(card,rolls,turnsRemaining,guide) {
  let dice=rolls[0];
  for(let left=2;left>=0;left--){
    const p={scorecard:card,currentDice:dice,turnsRemaining,rollsRemaining:left};
    const a=guide(p);
    if(a.type==='SCORE_NOW') return {p,a};
    assert(left>0&&a.type==='REROLL');
    dice=applyReroll(dice,a.held,rolls[3-left]);
  }
  throw Error('unscored turn');
}
for(let offset=start;offset<start+count;offset++) {
  const seed=first+offset,{guide}=cachedV1Guide(128),cache=new Map();
  const stream=fairRollStream(seed), initial=prefix(seed,guide,10);
  assert(initial.p.turnsRemaining===10);
  function tail(card,n) {
    const id=key(card);
    if(cache.has(id)) return cache.get(id);
    assert.equal(Object.values(card).flat().filter(v=>v===null).length,n);
    const den=denominator(n);
    const query=mode=>extendedBoundaryBatchValues(binary,[card],n,{mode,cap:250000,timeout:180000});
    let result;
    try {
      result=query('shared');
    } catch(e) {
      if(!(e instanceof ExactBoundaryLimit)) throw e;
      const ceiling=Object.fromEntries(CATEGORIES.map((c,j)=>[c,card[c].map(v=>v??maxima[j])]));
      const bound={lo:BigInt(calcTotals(card).totalBig)*den,hi:BigInt(calcTotals(ceiling).totalBig)*den,status:e.reason};
      cache.set(id,bound);
      return bound;
    }
    assert.equal(result.denominator,den);
    if(offset===start) assert.deepEqual(query('cold'),result);
    const [q]=result.numerators,value={lo:q,hi:q,status:'exact'};
    cache.set(id,value);return value;
  }
  function choose({p,a}) {
    const next=p.turnsRemaining-1,open=CATEGORIES.filter(c=>p.scorecard[c].includes(null));
    const cards=open.map(category=>applyScore(p.scorecard,p.currentDice,
      {type:'SCORE_NOW',category,score:calculateScore(category,p.currentDice)??0}));
    const v1=open.indexOf(a.category);
    assert.deepEqual(cards[v1],applyScore(p.scorecard,p.currentDice,a));
    const values=cards.map(card=>tail(card,next));
    const tops=open.map((_,j)=>j).filter(j=>values.every((v,k)=>k===j||values[j].lo>=v.hi));
    const j=tops.includes(v1)?v1:tops.find(k=>values[k].lo>values[v1].hi)??v1;
    const status=values.every(v=>v.status==='exact')?'exact':tops.length?'certified':'fallback';
    return {card:cards[j],audit:{turn:p.turnsRemaining,status,v1:a.category,chosen:open[j],
      bestLo:String(j===v1?0n:values[j].lo-values[v1].hi),den:String(denominator(next))}};
  }
  const exactTen=choose(initial);
  function run(variant) {
    let stop=initial,card;
    const steps=[];
    for(const n of [10,9,8]) {
      if(n!==10) stop=stopAt(card,stream[28-n],n,guide);
      if(offset===start) assert.deepEqual(recommend(stop.p).actions[0].category,stop.a.category);
      const scored=variant==='window'||(variant==='ten'&&n===10)?(n===10?exactTen:choose(stop)):null;
      card=scored?.card??applyScore(stop.p.scorecard,stop.p.currentDice,stop.a);
      if(scored) steps.push(scored.audit);
    }
    const end=tail(card,7);
    assert.equal(end.status,'exact');
    return {steps,q:end.lo.toString()};
  }
  const initialType=initial.a.smallPoints>0||initial.a.score>0?'positive':'scratch';
  console.log(JSON.stringify({seed,...(mode==='replication'?{initialType}:{}),v1:run('v1'),ten:run('ten'),window:run('window')}));
}
