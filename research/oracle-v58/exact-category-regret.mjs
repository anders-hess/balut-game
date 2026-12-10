import assert from 'node:assert/strict';
import {BIG_POINT_RULES,CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore} from '../../src/logic/scoring.js';
import {recommend} from '../../src/logic/oracle/index.js';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,applyReroll} from './paired-benchmark.mjs';
import {applyScore} from './rollout-screen.mjs';

const binary=process.argv[2],first=3850000000,games=256,target=23;
const D=7776n**12n;
const bp=n=>Number(n)/Number(D);

function prefix(seed,guide) {
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(const [turn,rolls] of fairRollStream(seed).entries()) {
    let dice=rolls[0];
    for(let left=2;left>=0;left--) {
      const p={currentDice:dice,scorecard:card,rollsRemaining:left,turnsRemaining:28-turn};
      const a=guide(p);
      if(a.type==='SCORE_NOW') {
        if(turn===target) return {p,a};
        card=applyScore(card,dice,a);
        break;
      }
      assert.equal(a.type,'REROLL');
      assert(left>0);
      dice=applyReroll(dice,a.held,rolls[3-left]);
    }
  }
  throw Error('missed target turn');
}

function evaluate(seed) {
  const {p,a}=prefix(seed,cachedV1Guide(64).guide);
  const {scorecard:card,currentDice:dice,rollsRemaining}=p;
  const scores=CATEGORIES.filter(category=>card[category].includes(null)).map(category=>{
    const score=calculateScore(category,dice)??0;
    const slots=card[category].filter(x=>x===null).length;
    const {threshold}=BIG_POINT_RULES[category];
    const short=threshold===null?null:threshold-card[category].reduce((s,v)=>s+(v??0),0);
    return {category,score,slots,short};
  });
  const cards=scores.map(s=>applyScore(card,dice,{...s,type:'SCORE_NOW'}));
  const {numerators,denominator}=boundaryBatchValues(binary,cards,4);
  assert.equal(denominator,D);
  const base=scores.findIndex(s=>s.category===a.category);
  assert(base>=0);
  assert.equal(scores[base].score,a.smallPoints);
  if(seed===first) {
    const deployed=prefix(seed,p=>recommend(p).actions[0]);
    assert.deepEqual(deployed.p,p);
    assert.equal(deployed.a.category,a.category);
    assert.deepEqual(boundaryBatchValues(binary,cards,4,{mode:'cold'}).numerators,numerators);
  }
  const best=numerators.reduce((i,n,j)=>n>numerators[i]?j:i,base);
  const gain=numerators[best]-numerators[base];
  const optimal=scores.filter((_,i)=>numerators[i]===numerators[best]);
  const kind=(a,b)=>a.score>0?(b.score>0?'positive-to-positive':'positive-to-scratch'):
    (b.score>0?'scratch-to-positive':'scratch-to-scratch');
  const kinds=[...new Set(optimal.map(s=>kind(scores[base],s)))];
  return {seed,dice:[...dice].sort().join(''),rollsRemaining,card,base:scores[base],best:scores[best],
    gain:String(gain),gainBP:bp(gain),kind:gain===0n?'tie':kinds.length===1?kinds[0]:'mixed-optimal-tie',
    actions:scores.map((s,i)=>({...s,numerator:String(numerators[i])}))};
}

const rows=Array.from({length:games},(_,i)=>evaluate(first+i));
function summarize(set) {
  const groups={}, swaps={}, mechanisms={};
  function add(bucket,key,row) {
    const v=bucket[key]??={count:0,sumBP:0};
    v.count++;
    v.sumBP+=row.gainBP;
  }
  for(const r of set) {
    add(groups,r.kind,r);
    if(r.kind==='tie')continue;
    add(swaps,r.base.category+' → '+r.best.category,r);
    const closesThreshold=r.best.short>0 && r.best.score>=r.best.short;
    const freesScarce=r.base.slots===1 && r.best.slots>1;
    add(mechanisms,JSON.stringify({closesThreshold,sparesLastSlotOfV1Category:freesScarce}),r);
  }
  const mean=set.reduce((s,r)=>s+r.gainBP,0)/set.length;
  const se=Math.sqrt(set.reduce((s,r)=>s+(r.gainBP-mean)**2,0)/(set.length-1)/set.length);
  return {n:set.length,mean,nominal95:[mean-1.96*se,mean+1.96*se],groups,swaps,mechanisms,
    topSeeds:[...set].sort((a,b)=>b.gainBP-a.gainBP).slice(0,5).map(r=>r.seed)};
}
console.log(JSON.stringify({first,games,denominator:String(D),summaries:[summarize(rows),summarize(rows.slice(0,128)),summarize(rows.slice(128))],rows}));
