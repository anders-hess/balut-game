import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {CATEGORIES, BIG_POINT_RULES} from '../../src/logic/gameConstants.js';
import {calculateScore,calcBonus} from '../../src/logic/scoring.js';
import {DIST,uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {nativeProbe} from './native-tail-probe.mjs';
import {actionId} from './rollout-screen.mjs';

import {checkSixRoot} from './six-root-check.mjs';
const transfer=process.argv[4]==='six';
const blocks=transfer?[['six',3990000000,128]]:[['train',3981000000,96],['dev',3982000000,48],['test',3983000000,128]];
const key=d=>[...d].sort().join('');
const rolls=DIST[5].map(x=>x.values);
const index=new Map(rolls.map((d,i)=>[key(d),i]));
// Root-constant offsets cancel. Only the scored category and bonus can change.
function features(card,c,score) {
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

for(const [name,start,count] of blocks) {
  const rows=[];
  for(let seed=start;seed<start+count;seed++) {
    const {guide}=cachedV1Guide(256);
    let root,base;
    prefix(seed,p=>{
      const a=guide(p);
      if(p.turnsRemaining===(transfer?6:5)&&p.rollsRemaining===1&&a.type==='REROLL') {root=p;base=a;}
      return a;
    });
    if(!root) continue;
    const probe=nativeProbe(process.argv[2],root,100000,120000,{withStopValues:true});
    assert.equal(probe.status,'SOLVED_INTEGER');
    const cats=CATEGORIES.filter(c=>root.scorecard[c].includes(null));
    const ids=new Map(), feats=[], leaves=[];
    const choices=rolls.map(d=>cats.map(c=>{
      const score=calculateScore(c,d)??0,id='score:'+c+':'+score;
      if(!ids.has(id)) {
        ids.set(id,feats.length); feats.push(features(root.scorecard,c,score)); leaves.push(probe.stopValues[id]);
      }
      return ids.get(id);
    }));
    const holds=uniqueSubsets(root.currentDice).filter(h=>h.length<5);
    const weights=holds.map(h=>DIST[5-h.length].map(({values,prob})=>[
      index.get(key([...h,...values])),Math.round(prob*7776)]));
    const q=weights.map((w,i)=>{
      assert.equal(w.reduce((s,[,n])=>s+n,0),7776);
      const v=w.reduce((s,[j,n])=>s+BigInt(n)*choices[j].map(k=>leaves[k]).reduce((a,b)=>a>b?a:b),0n);
      assert.equal(v,probe.actions[actionId({type:'REROLL',held:holds[i]})]); return String(v);
    });
    const ref=holds.map(key).indexOf(key(base.held)); assert(ref>=0);
    if(transfer && rows.length===0) checkSixRoot(process.argv[5],root,holds,q);
    rows.push({...(transfer?{dice:root.currentDice,card:root.scorecard}:{}),seed,ref,holds:holds.map(key),feats,choices,weights,q});
  }
  writeFileSync(process.argv[3]+'/'+name+'.json',JSON.stringify(rows));
}
