import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateScore,calcTotals} from '../../src/logic/scoring.js';
import {CATEGORIES,NUM_COLUMNS} from '../../src/logic/gameConstants.js';
import {DIST} from '../../src/logic/oracle/probabilities.js';
import {recommend} from '../../src/logic/oracle/index.js';
import {ExactBoundaryLimit,extendedBoundaryBatchValues} from './boundary-batch-values.mjs';
import {reachFirstRoll} from './eight-turn-expectation.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {applyReroll,fairRollStream,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore} from './rollout-screen.mjs';

const cfg={games:8192,seed:4259471000,tail:7,cap:250000,minTurns:15,maxTurns:18};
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
const prior=JSON.parse(readFileSync(new URL('./midgame-choice25-three-replication-results.json',import.meta.url)));
assert.deepEqual(cfg,prior.cfg);
function pair(row,guide,binary,check){
  const seed=row.seed,stream=fairRollStream(seed);
  const {scorecard:card}=reachFirstRoll(seed,guide,cfg.maxTurns,check);
  const changes=[],start=28-cfg.maxTurns;
  const patched=episode(card,stream,start,28-9,p=>{
    const a=guide(p),b=move(p,a);
    if(b)changes.push({turns:p.turnsRemaining,dice:p.currentDice,rolls:p.rollsRemaining,v1:actionId(a)});
    return b??a;
  });
  assert.deepEqual(changes,row.changes);
  const control=episode(card,stream,start,28-9,guide);
  const cards=[control,patched];
  const seven=extendedBoundaryBatchValues(binary,cards.map(c=>episode(c,stream,28-9,28-7,guide)),7,
    {cap:cfg.cap,mode:'cold'});
  assert.equal(String(seven.numerators[1]-seven.numerators[0]),row.boundary);
  try{
    const nine=extendedBoundaryBatchValues(binary,cards,9,{cap:cfg.cap,timeout:180000});
    if(check)assert.deepEqual(nine,extendedBoundaryBatchValues(binary,cards,9,{cap:cfg.cap,mode:'cold',timeout:180000}));
    return {seed,seven:row.boundary,nine:String(nine.numerators[1]-nine.numerators[0]),cold:check?2:0};
  }catch(e){
    if(!(e instanceof ExactBoundaryLimit))throw e;
    return {seed,seven:row.boundary,nine:null,reason:e.reason,cold:0};
  }
}
const [mode,first,second,third]=process.argv.slice(2);
if(mode==='run'){
  const {guide}=cachedV1Guide();
  for(let i=Number(second);i<Math.min(Number(third),prior.rows.length);i++)
    console.log(JSON.stringify(pair(prior.rows[i],guide,first,i%32===0)));
}else{
  assert.equal(mode,'report');
  const rows=first.split(',').flatMap(p=>readFileSync(p,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
  assert.deepEqual(rows.map(r=>r.seed),prior.rows.map(r=>r.seed));
  const read=(n,h)=>Number(BigInt(n))/Number(7776n**BigInt(3*h));
  const lookup=new Map(rows.map(r=>[r.seed,r]));
  const arrays={seven:[],pairedNine:[],matchedSeven:[],nineMinusSevenMatched:[]};
  const solved=rows.filter(r=>r.nine!==null);
  for(let i=0;i<cfg.games;i++){
    const r=lookup.get(cfg.seed+i);
    arrays.seven.push(r?read(r.seven,7):0);
    if(!r||r.nine!==null){
      const nine=r?read(r.nine,9):0,seven=r?read(r.seven,7):0;
      arrays.pairedNine.push(nine);arrays.matchedSeven.push(seven);arrays.nineMinusSevenMatched.push(nine-seven);
    }
  }
  assert.equal(summarize(arrays.seven).mean,prior.expectedAtTail.whole.mean);
  // Monotone scoring: independent maxima over all dice for each slot give
  // a legal universal upper bound, even without any constrained solver.
  const uniform=fn=>Object.fromEntries(CATEGORIES.map(c=>[c,Array(NUM_COLUMNS).fill(fn(c))]));
  const max=calcTotals(uniform(c=>Math.max(...DIST[5].map(d=>calculateScore(c,d.values)??0)))).totalBig;
  const min=calcTotals(uniform(()=>0)).totalBig, missing=rows.length-solved.length;
  const denom=7776n**27n,sum=solved.reduce((a,r)=>a+BigInt(r.nine),0n);
  const allowance=BigInt(missing*(max-min))*denom;
  const fullCohortBound={min,max,missing,lowerNumerator:String(sum-allowance),upperNumerator:String(sum+allowance),
    denominator:String(BigInt(cfg.games)*denom),
    range:[sum-allowance,sum+allowance].map(n=>Number(n)/Number(BigInt(cfg.games)*denom))};
  const summary={cfg,horizon:9,fullCohortBound,pairs:rows.length,solved:solved.length,cold:rows.reduce((s,r)=>s+r.cold,0),
    matchedGames:arrays.pairedNine.length,status:solved.length===rows.length?'ALL_EXACT':'CAPPED_SUBSET',
    ...Object.fromEntries(Object.entries(arrays).map(([k,a])=>[k,summarize(a)])),
    triggeredNine:solved.length?summarize(solved.map(r=>read(r.nine,9))):null};
  console.log(JSON.stringify(summary,null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
