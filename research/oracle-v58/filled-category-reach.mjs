import {BIG_POINT_RULES} from '../../src/logic/gameConstants.js';

// Exact bounds on this category's eventual Big Points; not its expectation.
export function filledBounds(slots, cat){
  const points=BIG_POINT_RULES[cat].points;
  if(BIG_POINT_RULES[cat].type!=='filled'||slots.length!==4)throw Error('not a filled category');
  if(slots.some(x=>x===0))return [0,0];
  return [slots.every(x=>x!==null)?points:0,points];
}
export function filledCeiling(card){
  return ['straight','fullHouse'].reduce((s,c)=>s+filledBounds(card[c],c)[1],0);
}
