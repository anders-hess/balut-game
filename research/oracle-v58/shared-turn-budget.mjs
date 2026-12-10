import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore,calcTotals} from '../../src/logic/scoring.js';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {fairRollStream,summarize} from './paired-benchmark.mjs';
import {applyScore} from './rollout-screen.mjs';
import {boundaryBatchValues} from './boundary-batch-values.mjs';
import {prefix} from './five-turn-scoring-prefix.mjs';

// Common fixed experimental scenarios, disjoint from all root blocks.
const scenarios=Array.from({length:64},(_,i)=>fairRollStream(3872000000+i).slice(0,4).map(
  rolls=>Object.fromEntries(CATEGORIES.map(c=>[c,Math.max(...rolls.map(d=>calculateScore(c,d)??0))]))));
function values(card,turns) {
  const slots=CATEGORIES.flatMap(c=>card[c].flatMap((v,j)=>v===null?[[c,j]]:[]));
  assert.equal(slots.length,4);
  const filled=Object.fromEntries(CATEGORIES.map(c=>[c,[...card[c]]]));
  let shared=-Infinity;
  function assign(i,mask) {
    if(i===slots.length) {shared=Math.max(shared,calcTotals(filled).totalBig);return;}
    const [c,j]=slots[i];
    for(let t=0;t<4;t++) if(!(mask & (1<<t))) {
      filled[c][j]=turns[t][c];
      assign(i+1,mask | (1<<t));
    }
  }
  assign(0,0);
  // Independent categories may reuse a turn. Within each category the
  // highest k distinct offers maximize all monotone terminal rewards.
  for(const c of CATEGORIES) {
    const offers=turns.map(x=>x[c]).sort((a,b)=>b-a);
    let i=0;
    card[c].forEach((v,j)=>{if(v===null) filled[c][j]=offers[i++];});
  }
  const independent=calcTotals(filled).totalBig;
  assert(independent>=shared);
  return {shared,independent};
}
const toy=Object.fromEntries(CATEGORIES.map(c=>[c,[0,0,0,0]]));
toy.fours=[16,16,16,null];toy.fives=[20,20,20,null];toy.balut=[0,0,null,null];
const toyTurns=Array.from({length:4},(_,i)=>({fours:i?0:4,fives:i?0:5,balut:0}));
assert.equal(values(toy,toyTurns).independent-values(toy,toyTurns).shared,2);
function evaluate(seed) {
  const {p,a}=prefix(seed,cachedV1Guide(64).guide);
  const actions=CATEGORIES.filter(c=>p.scorecard[c].includes(null)).map(category=>({
    type:'SCORE_NOW',category,score:calculateScore(category,p.currentDice)??0}));
  const cards=actions.map(x=>applyScore(p.scorecard,p.currentDice,x));
  const base=actions.findIndex(x=>x.category===a.category);
  const candidates=actions.flatMap((x,i)=>x.score>0?[i]:[]);
  const eligible=actions[base].score>0&&candidates.length>=2;
  const model={shared:base,independent:base};
  if(eligible) {
    const scores=new Map(candidates.map(i=>{
      const sums={shared:0,independent:0};
      for(const t of scenarios) {
        const q=values(cards[i],t);
        for(const k of Object.keys(sums)) sums[k]+=q[k];
      }
      return [i,sums];
    }));
    for(const k of Object.keys(model)) for(const i of candidates)
      if(scores.get(i)[k]>scores.get(model[k])[k]) model[k]=i;
  }
  // Oracle labels used only after both decisions are fixed.
  const q=boundaryBatchValues(process.argv[2],cards,4);
  const best=q.numerators.reduce((a,b)=>a>b?a:b);
  const positiveBest=eligible?candidates.reduce((a,i)=>q.numerators[i]>a?q.numerators[i]:a,q.numerators[base]):q.numerators[base];
  const bp=n=>Number(n)/Number(q.denominator);
  const row={seed,eligible,positiveOpportunity:bp(positiveBest-q.numerators[base]),v1Regret:bp(best-q.numerators[base])};
  for(const [k,i] of Object.entries(model)) {
    row[k]={changed:i!==base,gain:bp(q.numerators[i]-q.numerators[base]),regret:bp(best-q.numerators[i])};
  }
  return row;
}
function suite(first,count) {
  const rows=Array.from({length:count},(_,i)=>evaluate(first+i));
  function stats(rs) {
    const out={n:rs.length,v1Regret:summarize(rs.map(r=>r.v1Regret)).mean,
      positiveOpportunity:summarize(rs.map(r=>r.positiveOpportunity)).mean};
    for(const k of ['shared','independent']) {
      const gains=rs.map(r=>r[k].gain);
      out[k]={changed:rs.filter(r=>r[k].changed).length,wins:gains.filter(v=>v>0).length,
        losses:gains.filter(v=>v<0).length,gain:summarize(gains),regret:summarize(rs.map(r=>r[k].regret)).mean};
    }
    out.paired=summarize(rs.map(r=>r.shared.gain-r.independent.gain));
    return out;
  }
  return {first,all:stats(rows),eligible:stats(rows.filter(r=>r.eligible))};
}
console.log(JSON.stringify({development:suite(3870000000,128),holdout:suite(3871000000,512)},null,2));
