import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateScore,calcTotals} from '../../src/logic/scoring.js';
import {recommend} from '../../src/logic/oracle/index.js';
import {ExactBoundaryLimit,extendedBoundaryBatchValues} from './boundary-batch-values.mjs';
import {makeDeepSolver} from './deep-paired-benchmark.mjs';
import {reachFirstRoll} from './eight-turn-expectation.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {applyReroll,fairRollStream,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore} from './rollout-screen.mjs';

const cfg={games:512,seed:4259511000,tail:9,cap:250000,minTurns:15,maxTurns:18};
const override={type:'SCORE_NOW',category:'choice',smallPoints:25};
function move(p,a){
  if(p.turnsRemaining<cfg.minTurns||p.turnsRemaining>cfg.maxTurns||a.type!=='SCORE_NOW'||
    !((a.category==='fives'&&a.smallPoints===15)||(a.category==='sixes'&&a.smallPoints===18))||
    !p.scorecard.choice.includes(null)||calculateScore('choice',p.currentDice)!==25)return null;
  const shown=recommend(p).actions;
  assert.equal(actionId(shown[0]),actionId(a));
  return shown.some(x=>x.type==='SCORE_NOW'&&x.category==='choice')?null:override;
}
function episode(card,stream,begin,end,policy){
  for(let t=begin;t<end;t++){
    let currentDice=stream[t][0];
    for(let j=0;j<3;j++){
      const p={scorecard:card,currentDice,rollsRemaining:2-j,turnsRemaining:28-t};
      const a=policy(p);
      if(a.type==='SCORE_NOW'){card=applyScore(card,currentDice,a);break;}
      assert.equal(a.type,'REROLL');assert(j<2);
      currentDice=applyReroll(currentDice,a.held,stream[t][j+1]);
    }
  }
  return card;
}
function pair(i,guide,solve,binary){
  const seed=cfg.seed+i,stream=fairRollStream(seed);
  const {scorecard:card}=reachFirstRoll(seed,guide,cfg.maxTurns,i%32===0);
  const changes=[],edge=28-cfg.tail,start=28-cfg.maxTurns;
  const control=episode(card,stream,start,edge,guide);
  const patched=episode(card,stream,start,edge,p=>{
    const a=guide(p),b=move(p,a);
    if(b)changes.push({turns:p.turnsRemaining,dice:p.currentDice,rolls:p.rollsRemaining,v1:actionId(a)});
    return b??a;
  });
  if(!changes.length)assert.deepEqual(control,patched);
  const v1=calcTotals(episode(control,stream,edge,28,guide)).totalBig;
  const meter={exact:0,cap:0,timeout:0};
  function exact(p){
    const base=guide(p),out=solve(p);
    if(out.status!=='EXACT'){
      assert(['STATE_LIMIT','TIMEOUT'].includes(out.status));
      meter[out.status==='STATE_LIMIT'?'cap':'timeout']++;
      return base;
    }
    meter.exact++;
    const a=out.actions.find(x=>x.id===actionId(base));assert(a);
    const best=out.actions.reduce((m,x)=>x.lower>m.lower?x:m,a);
    return best===a?base:best;
  }
  const exact9=calcTotals(episode(control,stream,edge,28,exact)).totalBig;
  const combined=changes.length?calcTotals(episode(patched,stream,edge,28,exact)).totalBig:exact9;
  let gap='0',gapCap=null;
  if(changes.length){
    try{
      const r=extendedBoundaryBatchValues(binary,[control,patched],9,{cap:cfg.cap,timeout:180000});
      assert.equal(r.denominator,7776n**27n);
      gap=String(r.numerators[1]-r.numerators[0]);
    }catch(e){
      if(!(e instanceof ExactBoundaryLimit))throw e;
      gap=null;gapCap=e.reason;
    }
  }
  return {seed,v1,exact9,combined,meter,changes,gap,gapCap};
}
const [mode,first,second,third,fourth]=process.argv.slice(2);
if(mode==='run'){
  const lo=Number(third),hi=Number(fourth);assert(0<=lo&&lo<hi&&hi<=cfg.games);
  const {guide}=cachedV1Guide(),solve=makeDeepSolver(first,cfg.cap,60000,{maxTurns:10});
  for(let i=lo;i<hi;i++)console.log(JSON.stringify(pair(i,guide,solve,second)));
}else{
  assert.equal(mode,'report');
  const rows=first.split(',').flatMap(p=>readFileSync(p,'utf8').trim().split('\n').map(JSON.parse));
  assert.equal(rows.length,cfg.games);
  assert(rows.every((r,i)=>r.seed===cfg.seed+i));
  const stats=a=>({...summarize(a),n:a.length,wins:a.filter(x=>x>0).length,ties:a.filter(x=>x===0).length,losses:a.filter(x=>x<0).length});
  const summary={cfg,triggered:rows.filter(r=>r.changes.length).length,exact:rows.reduce((s,r)=>s+r.meter.exact,0),
    cap:rows.reduce((s,r)=>s+r.meter.cap,0),timeout:rows.reduce((s,r)=>s+r.meter.timeout,0),
    gapCaps:rows.filter(r=>r.gap===null).length,exact9VsV1:stats(rows.map(r=>r.exact9-r.v1)),
    combinedVsV1:stats(rows.map(r=>r.combined-r.v1)),combinedVsExact9:stats(rows.map(r=>r.combined-r.exact9)),
    expectedCombinedVsExact9:stats(rows.filter(r=>r.gap!==null).map(r=>Number(BigInt(r.gap))/Number(7776n**27n)))};
  console.log(JSON.stringify(summary,null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
