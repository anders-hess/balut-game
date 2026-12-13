import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateScore,calcTotals} from '../../src/logic/scoring.js';
import {recommend} from '../../src/logic/oracle/index.js';
import {nativeProbe} from './native-tail-probe.mjs';
import {exactActionsFromRun} from './deep-paired-benchmark.mjs';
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
const design={hardSeed:4259511183,freshSeed:4259541000,n:32,capLow:250000,capHigh:1000000,timeoutMs:60000};
function checkpoint(binary,p,guide,retry){
  const v1=guide(p),limit=design.capLow;
  const start=performance.now();
  const low=nativeProbe(binary,p,limit,design.timeoutMs,{maxTurns:10});
  const firstMs=performance.now()-start;
  const allow=p.turnsRemaining<=9&&low.status==='STATE_LIMIT'&&retry;
  const run=allow?nativeProbe(binary,p,design.capHigh,design.timeoutMs,{maxTurns:10}):low;
  if(run.status!=='SOLVED_INTEGER'){
    assert(['STATE_LIMIT','TIMEOUT'].includes(run.status));
    return {action:v1,row:{turns:p.turnsRemaining,dice:p.currentDice,rolls:p.rollsRemaining,low:low.status,final:run.status,
      route:'V1_FALLBACK',v1:actionId(v1),selected:actionId(v1),firstMs,totalMs:performance.now()-start}};
  }
  const exact=exactActionsFromRun(run),base=exact.actions.find(a=>a.id===actionId(v1));assert(base);
  const a=exact.actions.reduce((m,b)=>b.lower>m.lower?b:m,base);
  const action=a===base?v1:a;
  const row={turns:p.turnsRemaining,dice:p.currentDice,rolls:p.rollsRemaining,low:low.status,final:run.status,
    route:allow?'RETRY_EXACT':'DIRECT_EXACT',v1:actionId(v1),selected:actionId(action),states:run.states,
    gain:Number(a.lower-base.lower)/Number(run.denominator),firstMs,totalMs:performance.now()-start};
  return {action,row,run};
}
function hard(binary,guide){
  const prior=JSON.parse(readFileSync(new URL('./midgame-choice25-combined-results.json',import.meta.url)));
  const old=prior.rows.find(r=>r.seed===design.hardSeed);assert.equal(old.meter.cap,6);
  const stream=fairRollStream(old.seed),edge=28-9,start=28-cfg.maxTurns;
  const {scorecard:card}=reachFirstRoll(old.seed,guide,cfg.maxTurns,true);
  const changes=[];
  const base=episode(card,stream,start,edge,guide);
  const patched=episode(card,stream,start,edge,p=>{
    const a=guide(p),b=move(p,a);
    if(b)changes.push({turns:p.turnsRemaining,dice:p.currentDice,rolls:p.rollsRemaining,v1:actionId(a)});
    return b??a;
  });
  assert.deepEqual(changes,old.changes);
  const suites=[];
  for(const [arm,c] of Object.entries({base,patched})){
    for(const retry of [false,true]){
      const rows=[];
      const total=calcTotals(episode(c,stream,edge,28,p=>{
        const {action,row}=checkpoint(binary,p,guide,retry);rows.push(row);return action;
      })).totalBig;
      suites.push({arm,retry,total,rows});
    }
  }
  assert.equal(suites[0].total,old.exact9);assert.equal(suites[2].total,old.combined);
  assert.equal(suites.filter(s=>!s.retry).flatMap(s=>s.rows).filter(r=>r.route==='V1_FALLBACK').length,old.meter.cap);
  return {seed:old.seed,suites};
}
const [mode,binary,start,end]=process.argv.slice(2);
const {guide}=cachedV1Guide();
if(mode==='hard')console.log(JSON.stringify(hard(binary,guide),null,2));
else if(mode==='fresh'){
  for(let i=Number(start);i<Number(end);i++){
    const seed=design.freshSeed+i,rows=[];
    for(const depth of [10,9]){
      const p=reachFirstRoll(seed,guide,depth,i%8===0);
      const r=checkpoint(binary,p,guide,true);
      if(r.run&&i%8===0){
        const independent=nativeProbe(binary,p,design.capHigh,design.timeoutMs,{maxTurns:10});
        assert.equal(independent.status,'SOLVED_INTEGER');
        assert.equal(independent.denominator,r.run.denominator);
        assert.deepEqual(independent.actions,r.run.actions);
        r.row.coldActions=Object.keys(independent.actions).length;
      }
      rows.push(r.row);
    }
    console.log(JSON.stringify({seed,rows}));
  }
}else{
  assert.equal(mode,'report');
  const hard=JSON.parse(readFileSync(binary,'utf8'));
  const load=p=>readFileSync(p,'utf8').trim().split('\n').map(JSON.parse);
  const fresh=start.split(',').flatMap(load);
  assert.equal(fresh.length,design.n);assert(fresh.every((r,i)=>r.seed===design.freshSeed+i));
  const stats=(rows)=>({routes:Object.fromEntries(['DIRECT_EXACT','RETRY_EXACT','V1_FALLBACK'].map(k=>[k,rows.filter(r=>r.route===k).length])),
    better:rows.filter(r=>r.gain>0).length,
    worstMs:Math.max(...rows.map(r=>r.totalMs)),expectedImprovement:summarize(rows.map(r=>r.gain??0))});
  const summary={design,hard:hard.suites.map(s=>{
      const {expectedImprovement,...observed}=stats(s.rows);
      return {arm:s.arm,retry:s.retry,total:s.total,...observed,
        meanObservedActionGain:expectedImprovement.mean,maxObservedActionGain:expectedImprovement.max};
    }),
    fresh:Object.fromEntries([10,9].map(n=>[n,stats(fresh.flatMap(r=>r.rows).filter(r=>r.turns===n))])),
    coldActions:fresh.flatMap(r=>r.rows).reduce((a,r)=>a+(r.coldActions??0),0)};
  console.log(JSON.stringify(summary,null,2));
}
