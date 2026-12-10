import assert from 'node:assert/strict';
import {applyScore} from './rollout-screen.mjs';
import {panel} from './causal-score-panels.mjs';
const D=7776n**12n;
export function pooledPick(binary,positive,a,card,dice,t,scenarioSeed,guide) {
  const base=positive.findIndex(x=>x.category===a.category);
  assert(base>=0);
  const cards=positive.map(x=>applyScore(card,dice,x));
  const s=scenarioSeed;
  // Frozen pooled strong continuation: v1 through its stopping
  // point at five turns, optimal category there, exact four-turn tail.
  const q=panel(binary,{t,cards},s,16,guide).sums.map(x=>x.strong);
  const pick=q.reduce((best,v,j)=>v>q[best]?j:best,base);
  return pick!==base && 4n*(q[pick]-q[base])>=16n*D ? positive[pick] : a;
}
