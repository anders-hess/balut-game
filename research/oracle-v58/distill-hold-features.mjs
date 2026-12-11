import {CATEGORIES,BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calcBonus} from '../../src/logic/scoring.js';

// Root-constant offsets cancel. Only the scored category and bonus can change.
export function features(card,c,score) {
  const slots=card[c], rule=BIG_POINT_RULES[c];
  const remaining=slots.filter(x=>x===null).length-1;
  const total=slots.reduce((a,b)=>a+b,0)+score;
  const possible=!slots.includes(0)&&score>0;
  const earned=rule.type==='sum'?Number(total>=rule.threshold)*rule.points:
    rule.type==='filled'?Number(possible&&remaining===0)*rule.points:Number(score>0)*2;
  const before=rule.type==='sum'?Number(total-score>=rule.threshold)*rule.points:0;
  const delta=earned-before;
  const sums=Object.values(card).flat().reduce((a,b)=>a+b,0);
  const bonus=calcBonus(sums+score)-calcBonus(sums);
  const f=[score/50,delta,bonus];
  for(const cat of CATEGORIES) {
    const active=cat===c;
    f.push(active?1:0,active&&remaining===0?1:0);
    const potential=s=>{
      if(rule.type==='sum') return Math.min(1,s/rule.threshold);
      return rule.type==='filled'?Number(!slots.includes(0)):0;
    };
    const progress=rule.type==='filled'?Number(possible)-potential(total-score):
      potential(total)-potential(total-score);
    f.push(active?progress:0,active&&remaining>0?progress:0);
  }
  return f;
}
