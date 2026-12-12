import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {CATEGORIES} from '../../src/logic/gameConstants.js';
import {calculateScore,calcTotals} from '../../src/logic/scoring.js';
import {applyScore} from './rollout-screen.mjs';
import {prefix} from './five-turn-scoring-prefix.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';

const [binary,begin,end,orderFlag='0',experiment='shared',resultPath,single]=process.argv.slice(2);
assert(Number.isInteger(+begin)&&Number.isInteger(+end)&&+begin>=0&&+begin<+end&&+end<=48);
assert(['0','1'].includes(orderFlag));
const ref=readFileSync(new URL('./exact-category-eleven-budget-250k.jsonl',import.meta.url),'utf8').trimEnd().split('\n').map(JSON.parse);
assert.equal(ref.length,48);
assert(['shared','keep','verify'].includes(experiment));
const keep=experiment!=='shared';
const sharedArchive=keep?readFileSync(new URL('./exact-category-eleven-shared-results.jsonl',import.meta.url),'utf8').trimEnd().split('\n').map(JSON.parse):null;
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
  return {values,ms,memoBefore:out.map(x=>x.memoBefore??null),retained:out.map(x=>x.memoRetained??null)};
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
const allResults=resultPath?readFileSync(resultPath,'utf8').trimEnd().split('\n').map(JSON.parse):null;
let independentChecks=0;
for(let i=+begin;i<+end;i++){
  const row=ref[i],seed=4258881000+i;
  assert.equal(row.seed,seed);
  const {guide}=cachedV1Guide(256);
  const input=evaluate(prefix(seed,guide,11),row);
  if(experiment==='verify'){
    const rows=input.trimEnd().split('\n').map(x=>x.split(' '));
    if(i===0){
      // Exhaust a tiny budget, repeat at full budget, change horizon, then
      // return. The small aborted memo is reused only at the same horizon.
      const eight=[4,4,0,0,0,0,0,0,0,0,0,0,0,0,0,1].join(' ');
      const ten=rows[0].join(' '), tiny=[...rows[0].slice(0,-1),'32'].join(' ');
      const r=spawnSync(binary,['shared-keep-completed'],{
        input:[tiny,ten,eight,tiny].join('\n')+'\n',encoding:'utf8',timeout:240000});
      assert.ifError(r.error);assert.equal(r.status,0,r.stderr);
      const [x,y,z,t]=r.stdout.trimEnd().split('\n').map(JSON.parse);
      assert.equal(x.status,'STATE_LIMIT');assert(x.memoRetained>0&&x.memoRetained<32);
      assert.equal(y.memoBefore,x.memoRetained);assert.equal(y.cleared,false);
      assert.equal(z.memoBefore,0);assert.equal(t.memoBefore,0);
      assert.equal(z.cleared,true);assert.equal(t.cleared,true);
      // A killed worker yields no certified result; retry in a fresh process.
      const killed=spawnSync(binary,['shared-keep-completed'],{input:ten+'\n',encoding:'utf8',timeout:1});
      assert.equal(killed.error?.code,'ETIMEDOUT');
    }
    assert.equal(allResults[i].seed,seed);
    for(let j=0;j<rows.length;j++){
      const n=allResults[i].values[j].n;
      if(n===undefined||sharedArchive[i].values[j].n!==undefined||row.values[j].n!==undefined)continue;
      const r=spawnSync(single,[...rows[j].slice(0,-1),'1','2','3','4','5','2','500000'],{encoding:'utf8',timeout:180000});
      assert.ifError(r.error);assert.equal(r.status,0,r.stderr);
      const q=JSON.parse(r.stdout);
      assert.equal(q.status,'EXACT_INTEGER');assert.equal(q.beforeRollNumerator,n);
      assert.equal(BigInt(q.beforeRollDenominator),D);
      independentChecks++;
    }
    continue;
  }
  const control=keep?'shared':'cold', candidate=keep?'shared-keep-completed':'shared';
  const modes=(i+Number(orderFlag))%2===0?[control,candidate]:[candidate,control];
  const obs=Object.fromEntries(modes.map(m=>[m,run(m,input,row.open.length)]));
  const current=obs[candidate], baseline=obs[control];
  const expected=keep?sharedArchive[i]:row;
  assert.deepEqual(baseline.values,expected.values);
  if(keep)assert.deepEqual(baseline.memoBefore,expected.memoBefore);
  current.values.forEach((v,j)=>{
    for(const old of [row,expected])if(v.n!==undefined&&old.values[j].n!==undefined)assert.equal(v.n,old.values[j].n);
  });
  const full=current.values.every(v=>v.n!==undefined);
  let best=row.v1;
  if(full) for(let j=0;j<row.open.length;j++) if(BigInt(current.values[j].n)>BigInt(current.values[best].n))best=j;
  const gain=full?BigInt(current.values[best].n)-BigInt(current.values[row.v1].n):0n;
  console.log(JSON.stringify({seed,values:current.values,memoBefore:current.memoBefore,...(keep?{retained:current.retained}:{}),
    full,best,gain:String(gain)}));
  console.error(JSON.stringify({seed,first:modes[0],cold:baseline.ms,shared:current.ms}));
}

if(experiment==='verify') console.log(JSON.stringify({independentChecks, stateCapAndTimeoutFixture:+begin===0?'pass':'not run'}));
