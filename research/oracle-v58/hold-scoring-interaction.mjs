import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore} from '../../src/logic/scoring.js';
import {DIST} from '../../src/logic/oracle/probabilities.js';
import {fairRollStream} from './paired-benchmark.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {applyScore} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {oneTurn} from './frozen-hold-turn.mjs';

const [binary, offsetText,countText]=process.argv.slice(2);
const offset=Number(offsetText), count=Number(countText), first=4258771000;
assert(Number.isInteger(offset)&&Number.isInteger(count)&&offset>=0&&count>0&&offset+count<=128);
const key=d=>[...d].sort().join('');
function solve({p,base,pick},guide,coldCheck) {
  const cards=[], ids=new Map(), rolls=new Map();
  const open=CATEGORIES.filter(c=>p.scorecard[c].includes(null));
  function leaf(dice) {
    const k=key(dice);
    if(!rolls.has(k)) {
      const fixed=guide({...p,currentDice:dice,rollsRemaining:0});
      assert.equal(fixed.type,'SCORE_NOW');
      const options=open.map(category=>{
        const score=calculateScore(category,dice)??0;
        const card=applyScore(p.scorecard,dice,{type:'SCORE_NOW',category,score});
        const id=JSON.stringify(card);
        if(!ids.has(id)){ids.set(id,cards.length);cards.push(card);}
        return ids.get(id);
      });
      const v1=ids.get(JSON.stringify(applyScore(p.scorecard,dice,fixed)));
      assert.equal(v1,options[open.indexOf(fixed.category)]);
      rolls.set(k,{v1,options});
    }
    return rolls.get(k);
  }
  const holds=[base,pick];
  const outcomes=holds.map(h=>DIST[5-h.length].map(({values,prob})=>[leaf([...h,...values]),BigInt(Math.round(prob*7776))]));
  const batch=boundaryBatchValues(binary,cards,7);
  assert.equal(batch.denominator,7776n**21n);
  function value(row,nums,optimal) {
    return optimal?row.options.map(i=>nums[i]).reduce((a,b)=>a>b?a:b):nums[row.v1];
  }
  const sums=outcomes.map(out=>{
    assert.equal(out.reduce((s,[,w])=>s+w,0n),7776n);
    return [false,true].map(opt=>out.reduce((s,[r,w])=>s+w*value(r,batch.numerators,opt),0n));
  });
  if(coldCheck) {
    const cold=boundaryBatchValues(binary,cards,7,{mode:'cold'});
    assert.deepEqual(cold,batch);
    function ordered(d,opt) {
      if(d.length===5) return value(leaf(d),cold.numerators,opt);
      let sum=0n;
      for(let face=1;face<=6;face++) sum+=ordered([...d,face],opt);
      return sum;
    }
    holds.forEach((h,i)=>[false,true].forEach((opt,j)=>
      assert.equal(ordered(h,opt)*6n**BigInt(h.length),sums[i][j])));
  }
  const [[a,b],[c,d]]=sums;
  assert(b>=a&&d>=c);
  return {cells:sums.map(r=>r.map(String)),fixed:String(c-a),optimal:String(d-b),
    interaction:String((d-b)-(c-a)),category:String(b-a),coldCheck};
}
let checked=false;
for(let seed=first+offset;seed<first+offset+count;seed++) {
  const {guide}=cachedV1Guide(128),stream=fairRollStream(seed);
  let card=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  for(let t=0;t<20;t++) card=oneTurn(card,t,stream[t],guide,false).card;
  const root=oneTurn(card,20,stream[20],guide,false).candidate;
  const changed=Boolean(root&&key(root.base)!==key(root.pick));
  const result=changed?solve(root,guide,!checked):{fixed:'0',optimal:'0',interaction:'0'};
  checked ||= changed;
  console.log(JSON.stringify({seed,eligible:!!root,changed,...(changed?{base:key(root.base),pick:key(root.pick),dice:key(root.p.currentDice)}:{}),...result}));
}
