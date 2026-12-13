import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateScore} from '../../src/logic/scoring.js';
import {recommend} from '../../src/logic/oracle/index.js';
import {nativeProbe} from './native-tail-probe.mjs';
import {preparedPlayerImpact,preparePlayerImpact} from './prepared-player-impact.mjs';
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
const design={freshSeed:4259571000,n:12,hardSeed:4259511183,capLow:250000,capNine:400000,windows:[0,1000,3000,5000,7500,10000,15000]};
const noNumbers=r=>{assert.equal(r.method,'unavailable');assert.equal(r.recommendedId,r.v1ActionId);assert(!('rows' in r));};
function replay(binary,p,check){
  const n=p.turnsRemaining;
  const low=preparePlayerImpact(binary,p.scorecard,{cap:design.capLow});
  const high=n===9?preparePlayerImpact(binary,p.scorecard,{cap:design.capNine}):low;
  if(low.plan.status==='SOLVED_INTEGER'&&high.plan.status==='SOLVED_INTEGER'){
    const a=low.plan.values(p),b=high.plan.values(p);
    assert.deepEqual(a,b);
  }
  const elapsed=j=>j.completedAtMs-j.startedAtMs;
  const policy={original:low,adaptive:low.plan.status==='STATE_LIMIT'&&n===9?{...high,
    startedAtMs:low.startedAtMs,completedAtMs:low.completedAtMs+elapsed(high)}:low,upfront:high};
  const outcomes={};
  let audit=0,parityDone=false;
  for(const [name,job] of Object.entries(policy)){
    const final=preparedPlayerImpact(p,job,job.completedAtMs);
    if(final.method==='exact'&&check&&!parityDone){
      for(const q of [p,{...p,rollsRemaining:1,currentDice:[1,2,3,4,5]},
        {...p,rollsRemaining:0,currentDice:[3,3,4,5,6]}]){
        const cold=nativeProbe(binary,q,design.capNine,60000,{maxTurns:10});
        const expected=job.plan.values(q);
        assert.equal(cold.status,'SOLVED_INTEGER');
        assert.equal(cold.denominator,expected.denominator);
        assert.deepEqual(cold.actions,expected.actions);
        audit+=Object.keys(cold.actions).length;
      }
      parityDone=true;
    }
    const before=preparedPlayerImpact(p,job,job.startedAtMs-1);noNumbers(before);
    const stale=structuredClone(p);
    const c=Object.keys(stale.scorecard).find(k=>stale.scorecard[k].some(v=>v!==null));
    const i=stale.scorecard[c].findIndex(v=>v!==null);
    const positive={fours:4,fives:5,sixes:6,straight:15,fullHouse:5,choice:5,balut:25};
    stale.scorecard[c][i]=stale.scorecard[c][i]===0?positive[c]:0;
    const staleResult=preparedPlayerImpact(stale,job,job.completedAtMs);
    noNumbers(staleResult);assert.equal(staleResult.reason,'STALE_PREPARATION');
    const windows=Object.fromEntries(design.windows.map(w=>{
      const r=preparedPlayerImpact(p,job,job.startedAtMs+w);
      if(r.method==='exact')assert.deepEqual(r,final);else noNumbers(r);
      return [w,r.method==='exact'?'EXACT':r.reason];
    }));
    const best=final.method==='exact'?final.rows.find(a=>a.id===final.recommendedId).deltaVsV1BP:null;
    outcomes[name]={ms:elapsed(job),states:job.plan.states??null,final:final.method==='exact'?'EXACT':final.reason,
      choice:final.recommendedId,base:final.v1ActionId,bp:best?Number(BigInt(best.numerator))/Number(BigInt(best.denominator)):0,windows};
  }
  return {turns:n,audit,outcomes};
}
function hard(binary,guide){
  const seed=design.hardSeed,stream=fairRollStream(seed),edge=28-9,start=28-cfg.maxTurns;
  const {scorecard:card}=reachFirstRoll(seed,guide,cfg.maxTurns,true);
  for(const b of [false,true]){
    const card9=episode(card,stream,start,edge,p=>{const a=guide(p);return (b?move(p,a):null)??a;});
    console.log(JSON.stringify({seed,arm:b?'Choice25':'V1',...replay(binary,{scorecard:card9,currentDice:stream[edge][0],rollsRemaining:2,turnsRemaining:9},true)}));
  }
}
const [mode,first,second,third]=process.argv.slice(2);
const {guide}=cachedV1Guide();
if(mode==='hard')hard(first,guide);
else if(mode==='fresh'){
  for(let i=Number(second);i<Number(third);i++)for(const n of [10,9]){
    const seed=design.freshSeed+i,p=reachFirstRoll(seed,guide,n,i%6===0);
    console.log(JSON.stringify({seed,...replay(first,p,i%6===0)}));
  }
}else{
  assert.equal(mode,'report');
  const from=p=>readFileSync(p,'utf8').trim().split('\n').map(JSON.parse);
  const hard=from(first),fresh=second.split(',').flatMap(from);
  assert.equal(hard.length,2);assert.equal(fresh.length,2*design.n);
  for(const [i,r] of fresh.entries()){assert.equal(r.seed,design.freshSeed+Math.floor(i/2));assert.equal(r.turns,i%2?9:10);}
  const by=(rs,k)=>Object.fromEntries(design.windows.map(w=>{
    const a=rs.filter(r=>r.outcomes[k].windows[w]==='EXACT');
    return [w,{exact:a.length,better:a.filter(r=>r.outcomes[k].bp>0).length,
      perStartGain:a.reduce((s,r)=>s+r.outcomes[k].bp,0)/rs.length}];
  }));
  const summarizeGroup=rs=>Object.fromEntries(['original','adaptive','upfront'].map(k=>[k,{
    windows:by(rs,k),solved:rs.filter(r=>r.outcomes[k].final==='EXACT').length,
    worstMs:Math.max(...rs.map(r=>r.outcomes[k].ms))
  }]));
  console.log(JSON.stringify({design,checkedNumerators:[...fresh,...hard].reduce((a,r)=>a+r.audit,0),
    hard:summarizeGroup(hard),fresh9:summarizeGroup(fresh.filter(r=>r.turns===9)),
    fresh10:summarizeGroup(fresh.filter(r=>r.turns===10))},null,2));
}
