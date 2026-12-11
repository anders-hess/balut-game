import assert from 'node:assert/strict';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore} from '../../src/logic/scoring.js';
import {DIST,uniqueSubsets} from '../../src/logic/oracle/probabilities.js';
import {nativeProbe} from './native-tail-probe.mjs';
import {actionId} from './rollout-screen.mjs';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';

const first=3970000000,count=128,U=7776n;
const rolls=DIST[5].map(r=>r.values), key=d=>[...d].sort().join('');
const rollId=new Map(rolls.map((d,i)=>[key(d),i]));
const holds=DIST.slice(0,5).flat().map(r=>r.values);
const holdId=new Map(holds.map((d,i)=>[key(d),i]));
const legal=rolls.map(d=>uniqueSubsets(d).filter(h=>h.length<5).map(h=>holdId.get(key(h))));
const transitions=holds.map(h=>DIST[5-h.length].map(({values,prob})=>[
  rollId.get(key([...h,...values])),BigInt(Math.round(prob*7776))]));
for(const tr of transitions) assert.equal(tr.reduce((s,[,w])=>s+w,0n),U);
const max=xs=>xs.reduce((a,b)=>a>b?a:b);
function build(stops) {
  let previous=stops;
  const levels=[];
  for(let left=1;left<=2;left++) {
    const reroll=transitions.map(tr=>tr.reduce((s,[i,w])=>s+w*previous[i],0n));
    const bank=stops.map(x=>x*U**BigInt(left));
    levels[left]={bank,reroll};
    previous=rolls.map((_,i)=>max([bank[i],...legal[i].map(h=>reroll[h])]));
  }
  return levels;
}
const rows=[];
for(let seed=first;seed<first+count;seed++) {
  const observed=[],{guide}=cachedV1Guide(256);
  prefix(seed,p=>{
    const a=guide(p);
    if(p.turnsRemaining===5&&p.rollsRemaining>0) observed.push({p,a});
    return a;
  });
  assert.deepEqual(observed.map(r=>r.p.rollsRemaining),observed[0].a.type==='REROLL'?[2,1]:[2]);
  let opt,fixed;
  for(const {p,a} of observed) {
    const left=p.rollsRemaining,i=rollId.get(key(p.currentDice)),id=actionId(a);
    const probe=nativeProbe(process.argv[2],p,100000,120000,{withStopValues:true});
    assert.equal(probe.status,'SOLVED_INTEGER');
    if(!opt) {
      const open=CATEGORIES.filter(c=>p.scorecard[c].includes(null));
      opt=build(rolls.map(d=>max(open.map(c=>probe.stopValues['score:'+c+':'+(calculateScore(c,d)??0)]))));
      fixed=build(rolls.map(d=>probe.stopValues[actionId(guide({...p,currentDice:d,rollsRemaining:0}))]));
    }
    const bank=opt[left].bank[i],roll=max(legal[i].map(h=>opt[left].reroll[h]));
    const fixedStop=fixed[left].bank[i],fixedRoll=max(legal[i].map(h=>fixed[left].reroll[h]));
    for(const h of legal[i]) {
      assert.equal(opt[left].reroll[h],probe.actions[actionId({type:'REROLL',held:holds[h]})]);
    }
    assert.equal(bank,max(Object.entries(probe.actions).filter(([k])=>k.startsWith('score:')).map(([,v])=>v)));
    const stop=a.type==='SCORE_NOW',same=stop?bank:roll;
    const regret=max([bank,roll])-same,within=same-probe.actions[id];
    assert(regret>=0n&&within>=0n&&regret+within===max([bank,roll])-probe.actions[id]);
    rows.push({seed,left,dice:p.currentDice,card:p.scorecard,id,bank:String(bank),roll:String(roll),
      fixedStop:String(fixedStop),fixedRoll:String(fixedRoll),regret:String(regret),within:String(within)});
  }
}
console.log(JSON.stringify({first,count,rows}));
