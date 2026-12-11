import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore,calcTotals} from '../../src/logic/scoring.js';
import {applyScore} from './rollout-screen.mjs';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';

const [binary,begin,end,orderFlag='0']=process.argv.slice(2);
assert(Number.isInteger(+begin)&&Number.isInteger(+end)&&+begin>=0&&+begin<+end&&+end<=48);
assert(['0','1'].includes(orderFlag));
const ref=readFileSync(new URL('./exact-category-eleven-budget-250k.jsonl',import.meta.url),'utf8').trimEnd().split('\n').map(JSON.parse);
assert.equal(ref.length,48);
const D=7776n**30n,cap=250000;
function run(mode,input,count){
  const started=performance.now();
  const r=spawnSync(binary,[mode],{input,encoding:'utf8',timeout:240000,maxBuffer:2**20});
  const ms=Math.round(performance.now()-started);
  assert.ifError(r.error);
  assert.equal(r.status,0,r.stderr);
  const out=r.stdout.trimEnd().split('\n').map(JSON.parse);
  assert.equal(out.length,count);
  const values=out.map(x=>{
    if(x.status==='STATE_LIMIT')return {limit:x.status};
    const q=x.exact;
    assert.equal(q.status,'EXACT_INTEGER');
    assert.equal(q.remaining,10);
    assert.equal(BigInt(q.beforeRollDenominator),D);
    return {n:String(BigInt(q.beforeRollNumerator))};
  });
  return {values,ms,memoBefore:out.map(x=>x.memoBefore??null)};
}
function evaluate({p,a},row){
  const open=CATEGORIES.filter(c=>p.scorecard[c].includes(null));
  const scores=open.map(c=>calculateScore(c,p.currentDice)??0);
  assert.deepEqual({open,scores,dice:p.currentDice,left:p.rollsRemaining,v1:open.indexOf(a.category)},
    {open:row.open,scores:row.scores,dice:row.dice,left:row.left,v1:row.v1});
  return open.map((c,j)=>{
    const card=applyScore(p.scorecard,p.currentDice,{type:'SCORE_NOW',category:c,score:scores[j]});
    const {categoryTotals,totalSmall}=calcTotals(card);
    const slots=CATEGORIES.map(c=>card[c].filter(x=>x===null).length);
    assert.equal(slots.reduce((a,b)=>a+b,0),10);
    return [...slots,...['fours','fives','sixes','choice'].map(c=>categoryTotals[c]),
      ...['straight','fullHouse','balut'].map(c=>card[c].filter(x=>x>0).length),totalSmall,cap].join(' ');
  }).join('\n')+'\n';
}
for(let i=+begin;i<+end;i++){
  const row=ref[i],seed=4258881000+i;
  assert.equal(row.seed,seed);
  const {guide}=cachedV1Guide(256);
  const input=evaluate(prefix(seed,guide,11),row);
  const modes=(i+Number(orderFlag))%2===0?['cold','shared']:['shared','cold'];
  const obs=Object.fromEntries(modes.map(m=>[m,run(m,input,row.open.length)]));
  assert.deepEqual(obs.cold.values,row.values);
  obs.shared.values.forEach((v,j)=>{if(v.n!==undefined&&row.values[j].n!==undefined)assert.equal(v.n,row.values[j].n);});
  const full=obs.shared.values.every(v=>v.n!==undefined);
  let best=row.v1;
  if(full) for(let j=0;j<row.open.length;j++) if(BigInt(obs.shared.values[j].n)>BigInt(obs.shared.values[best].n))best=j;
  const gain=full?BigInt(obs.shared.values[best].n)-BigInt(obs.shared.values[row.v1].n):0n;
  console.log(JSON.stringify({seed,values:obs.shared.values,memoBefore:obs.shared.memoBefore,
    full,best,gain:String(gain)}));
  console.error(JSON.stringify({seed,first:modes[0],cold:obs.cold.ms,shared:obs.shared.ms}));
}
