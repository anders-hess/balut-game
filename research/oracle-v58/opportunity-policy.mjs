import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calcTotals} from '../../src/logic/scoring.js';
import {delta,predict} from './afterstate-score-model.mjs';
import {bpivScoreNow} from '../../src/logic/oracle/bpiv.js';
import {options} from './causal-score-panels.mjs';
import {applyScore} from './rollout-screen.mjs';
function features(card){
 const t=calcTotals(card), x=[t.totalBig,t.totalSmall/50];
 let slack=0,live=0;
 for(const c of CATEGORIES){
  const k=card[c].filter(x=>x===null).length,r=BIG_POINT_RULES[c];
  x.push(k/4);
  if(r.type==='sum'){
   const gap=Math.max(0,r.threshold-t.categoryTotals[c]);
   slack+=Math.min(1,gap/(r.threshold/4*Math.max(k,1)));
  }else if(r.type==='filled'&&k&&!card[c].includes(0))live++;
 }
 return [...x,slack,live,live*card.choice.filter(x=>x===null).length/4];
}
export function contrast(cards){return delta(features(cards[1]),features(cards[0]));}

export function challenger(p,inc){
 const bp=c=>bpivScoreNow(c.category,p.currentDice,p.scorecard,p.turnsRemaining).bpiv;
 return options(p.scorecard,p.currentDice).filter(c=>c.category!==inc.category).sort((u,v)=>bp(v)-bp(u))[0];
}
export function choose(model,p,inc){
 const alt=challenger(p,inc);
 if(!alt)return inc;
 const cards=[inc,alt].map(a=>applyScore(p.scorecard,p.currentDice,a));
 return predict(model,contrast(cards))>0?alt:inc;
}
