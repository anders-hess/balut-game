import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore} from '../../src/logic/scoring.js';
import {recommend} from '../../src/logic/oracle/index.js';
import {DIST,uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {advance} from './hold-label-prefix.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream} from './paired-benchmark.mjs';
import {applyScore} from './rollout-screen.mjs';

const binary=process.argv[2], first=3840000000, games=256;
const key=dice=>[...dice].sort().join('');
const D=7776n**13n;
const bp=n=>Number(n)/Number(D);
function ordered(k,visit,prefix=[]) {
  if (!k) return visit(prefix);
  for(let d=1;d<=6;d++) ordered(k-1,visit,[...prefix,d]);
}
// Independent count for every multiset in each possible reroll size.
for(let k=1;k<=5;k++) {
  const freq=new Map();
  ordered(k,d=>freq.set(key(d),(freq.get(key(d))??0)+1));
  assert.equal(freq.size,DIST[k].length);
  for(const {values,prob} of DIST[k])
    assert.equal(Math.round(prob*7776),freq.get(key(values))*6**(5-k));
}

function checkBaseline(p,base,numerator) {
  const cards=[],cache=new Map(),outcomes=[];
  assert.equal(key(recommend(p).actions[0].held),key(base.held));
  ordered(5-base.held.length,draw=>{
    const dice=[...base.held,...draw], k=key(dice);
    if(!cache.has(k)) {
      const choice=recommend({...p,currentDice:dice,rollsRemaining:0}).actions[0];
      cache.set(k,cards.length);
      cards.push(applyScore(p.scorecard,dice,choice));
    }
    outcomes.push(cache.get(k));
  });
  const cold=boundaryBatchValues(binary,cards,4,{mode:'cold'});
  const sum=outcomes.reduce((s,i)=>s+cold.numerators[i],0n);
  assert.equal(sum*6n**BigInt(base.held.length),numerator);
  assert.equal(cold.denominator*7776n,D);
}

function evaluate(seed,check) {
  const empty=Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)]));
  const {guide}=cachedV1Guide(256);
  const {p,base}=advance(empty,0,fairRollStream(seed),guide,[5,5]);
  if (!p) return null;
  const open=CATEGORIES.filter(c=>p.scorecard[c].includes(null));
  const cards=[],index=new Map(),leaves=new Map();
  for(const {values:dice} of DIST[5]) {
    const v1=guide({...p,currentDice:dice,rollsRemaining:0});
    const ids=open.map(category=>{
      const score=calculateScore(category,dice)??0, id=category+':'+score;
      if(!index.has(id)) {
        index.set(id,cards.length);
        cards.push(applyScore(p.scorecard,dice,{type:'SCORE_NOW',category,score}));
      }
      return index.get(id);
    });
    assert(open.includes(v1.category));
    leaves.set(key(dice),{fixed:ids[open.indexOf(v1.category)],ids});
  }
  const {numerators,denominator}=boundaryBatchValues(binary,cards,4);
  assert.equal(denominator*7776n,D);
  for(const leaf of leaves.values()) {
    leaf.fixed=numerators[leaf.fixed];
    leaf.opt=leaf.ids.map(i=>numerators[i]).reduce((a,b)=>a>b?a:b);
    assert(leaf.opt>=leaf.fixed);
  }
  const holds=uniqueSubsets(p.currentDice).filter(h=>h.length<5);
  const values=holds.map(held=>{
    let fixed=0n,opt=0n;
    for(const {values:draw,prob} of DIST[5-held.length]) {
      const leaf=leaves.get(key([...held,...draw])), weight=BigInt(Math.round(prob*7776));
      fixed+=weight*leaf.fixed;
      opt+=weight*leaf.opt;
    }
    return {fixed,opt};
  });
  const names=holds.map(key), ref=names.indexOf(key(base.held));
  assert(ref>=0);
  if(check) checkBaseline(p,base,values[ref].fixed);
  function report(mode) {
    const best=values.reduce((i,v,j)=>v[mode]>values[i][mode]?j:i,ref);
    return {hold:names[best],baseBP:bp(values[ref][mode]),gain:String(values[best][mode]-values[ref][mode])};
  }
  return {seed,dice:key(p.currentDice),open,v1:names[ref],fixed:report('fixed'),opt:report('opt')};
}
const rows=[];
for(let i=0;i<games;i++) {
  const row=evaluate(first+i,!rows.length);
  if(row) rows.push(row);
}
console.log(JSON.stringify({first,games,denominator:String(D),rows}));
