import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore} from '../../src/logic/scoring.js';
import {DIST,uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {fairRollStream,applyReroll} from './paired-benchmark.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {features} from './distill-hold-features.mjs';
import {applyScore} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';

const frozen=JSON.parse(readFileSync(new URL('./exact-hold-distillation-results.json',import.meta.url))).models[1];
assert.equal(frozen.margin,0.05);
assert.equal(frozen.weights.length,31);
const start=4258761000, total=128;
const [binary,off='0',count='128']=process.argv.slice(2);
const offset=Number(off), n=Number(count);
assert(Number.isInteger(offset)&&Number.isInteger(n)&&offset>=0&&n>0&&offset+n<=total);
const key=d=>d.slice().sort().join('');
const rollIndex=new Map(DIST[5].map(({values},i)=>[key(values),i]));
const multiplier=7776n;
const denominator=7776n**22n;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

function choose(p,base){
  const cats=CATEGORIES.filter(c=>p.scorecard[c].includes(null));
  const memory=new Map();
  const after=DIST[5].map(({values})=>Math.max(...cats.map(c=>{
    const score=calculateScore(c,values)??0,id=c+':'+score;
    if(!memory.has(id)) memory.set(id,features(p.scorecard,c,score)
      .reduce((a,v,i)=>a+v*frozen.weights[i],0));
    return memory.get(id);
  })));
  const holds=uniqueSubsets(p.currentDice).filter(h=>h.length<5);
  const q=holds.map(h=>DIST[5-h.length].reduce((r,{values,prob})=>
    r+Math.round(prob*7776)/7776*after[rollIndex.get(key([...h,...values]))],0));
  const ref=holds.findIndex(h=>key(h)===key(base.held));
  assert(ref>=0);
  const best=q.indexOf(Math.max(...q));
  return q[best]-q[ref]>=frozen.margin?holds[best]:base.held;
}

function oneTurn(card,t,rolls,guide,intervene) {
  let dice=rolls[0], candidate=null;
  for(let left=2;left>=0;left--){
    const p={scorecard:card,currentDice:dice,turnsRemaining:28-t,rollsRemaining:left};
    const a=guide(p);
    if(a.type==='SCORE_NOW') return {card:applyScore(card,dice,a),candidate};
    assert(left>0&&a.type==='REROLL');
    let held=a.held;
    if(left===1&&t>=19) {
      const pick=choose(p,a);
      candidate={p,base:held,pick};
      if(intervene) held=pick;
    }
    dice=applyReroll(dice,held,rolls[3-left]);
  }
  throw Error('unscored turn');
}

function exactDifference({p,base,pick},guide,check){
  const cards=[], byCard=new Map(), outcomes=new Map();
  const cardIndex=dice=>{
    const k=key(dice);
    if(!outcomes.has(k)){
      const a=guide({...p,currentDice:dice,rollsRemaining:0});
      const c=applyScore(p.scorecard,dice,a), id=JSON.stringify(c);
      if(!byCard.has(id)) {byCard.set(id,cards.length);cards.push(c);}
      outcomes.set(k,byCard.get(id));
    }
    return outcomes.get(k);
  };
  const weights=h=>DIST[5-h.length].map(({values,prob})=>[cardIndex([...h,...values]),Math.round(prob*7776)]);
  const w=[weights(base),weights(pick)];
  const {numerators,denominator:den}=boundaryBatchValues(binary,cards,7);
  assert.equal(den*multiplier,denominator);
  const sum=w.map(row=>{
    assert.equal(row.reduce((n,[,x])=>n+x,0),7776);
    return row.reduce((sum,[i,x])=>sum+BigInt(x)*numerators[i],0n);
  });
  if(check) {
    const cold=boundaryBatchValues(binary,cards,7,{mode:'cold'});
    assert.deepEqual(cold.numerators,numerators);
    function ordered(d) {
      if(d.length===5) return cold.numerators[cardIndex(d)];
      return [1,2,3,4,5,6].reduce((a,b)=>a+ordered([...d,b]),0n);
    }
    for(const [i,h] of [base,pick].entries()) assert.equal(ordered(h)*6n**BigInt(h.length),sum[i]);
  }
  return sum[1]-sum[0];
}

if(binary==='--replay-picks') {
  const prior=JSON.parse(readFileSync(new URL('./eight-transfer-results.json',import.meta.url))).models[1].rows;
  for(const row of prior){
    const rocks=fairRollStream(row.seed), {guide}=cachedV1Guide(128);
    let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
    for(let t=0;t<20;t++) card=oneTurn(card,t,rocks[t],guide,false).card;
    const c=oneTurn(card,20,rocks[20],guide,false).candidate;
    assert.deepEqual([key(c.base),key(c.pick),key(c.p.currentDice)],
      [row.base,row.pick,key(row.dice)]);
  }
  console.error('Reproduced '+prior.length+' archived frozen picks');
  process.exit(0);
}

let checked=false;
for(let seed=start+offset;seed<start+offset+n;seed++){
  const rocks=fairRollStream(seed), {guide}=cachedV1Guide(128);
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let t=0;t<19;t++) card=oneTurn(card,t,rocks[t],guide,false).card;
  const a9=oneTurn(card,19,rocks[19],guide,false), b9=oneTurn(card,19,rocks[19],guide,true);
  const a8=oneTurn(a9.card,20,rocks[20],guide,false), b8=oneTurn(b9.card,20,rocks[20],guide,true);
  const c=a8.candidate, changed=x=>!!x&&key(x.base)!==key(x.pick);
  const one=changed(c)?exactDifference(c,guide,!checked):0n;
  checked ||= changed(c);
  let window=0n;
  if(!same(a8.card,b8.card)){
    const r=boundaryBatchValues(binary,[a8.card,b8.card],7);
    assert.equal(r.denominator*multiplier,denominator);
    window=(r.numerators[1]-r.numerators[0])*multiplier;
  }
  console.log(JSON.stringify({seed,eligible:!!c,one:String(one),window:String(window),
    oneSwitch:changed(c),nineSwitch:changed(b9.candidate),eightSwitch:changed(b8.candidate),
    endCardChanged:!same(a8.card,b8.card),
    ...(!changed(c)?{}:{base:key(c.base),pick:key(c.pick),dice:key(c.p.currentDice)})}));
}
