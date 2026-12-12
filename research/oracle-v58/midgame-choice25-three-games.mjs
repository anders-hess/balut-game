import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateScore,calcTotals} from '../../src/logic/scoring.js';
import {recommend} from '../../src/logic/oracle/index.js';
import {extendedBoundaryBatchValues} from './boundary-batch-values.mjs';
import {makeDeepSolver} from './deep-paired-benchmark.mjs';
import {reachFirstRoll} from './eight-turn-expectation.mjs';
import {cachedV1Guide} from './fast-v1-guide.mjs';
import {applyReroll,fairRollStream,summarize} from './paired-benchmark.mjs';
import {actionId,applyScore} from './rollout-screen.mjs';

const cfg={games:4096,seed:4259461000,tail:7,cap:250000,minTurns:15,maxTurns:18};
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
function pair(i,guide,solve,batch){
  const seed=cfg.seed+i,stream=fairRollStream(seed);
  const {scorecard:card}=reachFirstRoll(seed,guide,cfg.maxTurns,i%128===0);
  const changes=[],edge=28-cfg.tail,start=28-cfg.maxTurns;
  let decisions=0;
  let switched=episode(card,stream,start,28-cfg.minTurns+1,p=>{
    const a=guide(p),b=move(p,a);
    if(b)changes.push({turns:p.turnsRemaining,dice:p.currentDice,rolls:p.rollsRemaining,v1:actionId(a)});
    return b??a;
  });
  // With identical prefix, no policy intervention means both arms are identical.
  if(!changes.length)return null;
  switched=episode(switched,stream,28-cfg.minTurns+1,edge,guide);
  const control=episode(card,stream,start,edge,guide);
  const evaluate=batch([control,switched]);
  function exact(p){
    decisions++;
    const a=guide(p),out=solve(p);assert.equal(out.status,'EXACT');
    const base=out.actions.find(x=>x.id===actionId(a));assert(base);
    const best=out.actions.reduce((m,x)=>x.lower>m.lower?x:m,base);
    return best===base?a:best;
  }
  const scores=[control,switched].map(c=>calcTotals(episode(c,stream,edge,28,exact)).totalBig);
  return {seed,changes,decisions,base:scores[0],patched:scores[1],
    boundary:String(evaluate.numerators[1]-evaluate.numerators[0])};
}
const [mode,first,second,third,fourth]=process.argv.slice(2);
if(mode==='run'){
  const lo=Number(third),hi=Number(fourth);assert(0<=lo&&lo<hi&&hi<=cfg.games);
  const {guide}=cachedV1Guide();
  const solve=makeDeepSolver(first,cfg.cap,20000);
  const batch=cards=>{
    const r=extendedBoundaryBatchValues(second,cards,cfg.tail,{cap:cfg.cap,mode:'cold'});
    assert.equal(r.denominator,7776n**21n);return r;
  };
  let n=0;
  for(let i=lo;i<hi;i++){const r=pair(i,guide,solve,batch);n++;if(r)console.log(JSON.stringify(r));}
  console.log(JSON.stringify({lo,hi,n}));
}else{
  assert.equal(mode,'report');
  const chunks=first.split(',').map(p=>readFileSync(p,'utf8').trim().split('\n').map(JSON.parse));
  let hi=0;
  const rows=chunks.flatMap(c=>{
    const count=c.pop();assert.equal(count.lo,hi);hi=count.hi;assert.equal(count.n,count.hi-count.lo);
    assert(c.every(r=>r.seed>=cfg.seed+count.lo&&r.seed<cfg.seed+count.hi));return c;
  });
  assert.equal(hi,cfg.games);
  const bySeed=new Map(rows.map(r=>[r.seed,r]));
  assert.equal(rows.length,bySeed.size);
  const realized=r=>r.patched-r.base, expected=r=>Number(BigInt(r.boundary))/Number(7776n**21n);
  const summarizeMetric=(fn)=>({
    whole:summarize(Array.from({length:cfg.games},(_,i)=>bySeed.has(cfg.seed+i)?fn(bySeed.get(cfg.seed+i)):0)),
    triggered:rows.length?summarize(rows.map(fn)):null,
    wins:rows.filter(r=>fn(r)>0).length,losses:rows.filter(r=>fn(r)<0).length,
  });
  const summary={cfg,triggered:rows.length,changes:rows.reduce((s,r)=>s+r.changes.length,0),
    exactDecisions:rows.reduce((s,r)=>s+r.decisions,0),realized:summarizeMetric(realized),
    expectedAtTail:summarizeMetric(expected)};
  console.log(JSON.stringify(summary,null,2).slice(0,-2)+',\n  "rows": [\n'+
    rows.map(row=>'    '+JSON.stringify(row)).join(',\n')+'\n  ]\n}');
}
