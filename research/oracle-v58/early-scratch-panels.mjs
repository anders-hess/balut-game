import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES,BIG_POINT_RULES } from '../../src/logic/gameConstants.js';
import { calculateScore,calcTotals } from '../../src/logic/scoring.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { evaluateFeasibleSchedule } from './action-bellman.mjs';
import { boundaryBatchValues } from './boundary-batch-values.mjs';
import { cachedV1Guide } from './fast-v1-guide.mjs';
import { prefix } from './five-turn-scoring-prefix.mjs';
import { fairRollStream,summarize } from './paired-benchmark.mjs';
import { actionId,applyScore,suffixBoundary } from './rollout-screen.mjs';

const design={phases:[24,16],perCell:8,seed:4258991000,limit:4096,
  diagnostic:4240131000,eval:4240141000,diagnosticN:16,evalN:24,tail:7};
const D=7776n**21n;
const {guide}=cachedV1Guide(512);
const isScratch=a=>actionId(a).endsWith(':0');
const load=p=>readFileSync(p,'utf8').trimEnd().split('\n').map(JSON.parse);
const phaseGroups=Object.fromEntries(design.phases.flatMap(t=>['scratch','positive'].map(f=>[t+':'+f,[]])));
const [mode,...args]=process.argv.slice(2);

if(mode==='nominate'){
  for(let i=0;i<design.limit&&!Object.values(phaseGroups).every(x=>x.length===design.perCell);i++){
    const seed=design.seed+i;
    for(const t of design.phases){
      const {p,a}=prefix(seed,guide,t);
      const group=t+':'+(isScratch(a)?'scratch':'positive');
      if(phaseGroups[group].length>=design.perCell)continue;
      const opp=CATEGORIES.filter(cat=>p.scorecard[cat].includes(null)&&
        ((calculateScore(cat,p.currentDice)??0)===0)!==isScratch(a));
      if(!opp.length)continue;
      assert.equal(actionId(recommend(p).actions[0]),actionId(a));
      const q=evaluateFeasibleSchedule({...p,rollsRemaining:0,adaptiveTurns:1});
      assert.equal(q.status,'FEASIBLE_LOWER');
      const b=q.actions.find(v=>isScratch(v)!==isScratch(a));
      const base=q.actions.find(v=>v.id===actionId(a));
      assert(b&&base&&opp.includes(b.category));
      const {lower,...action}=b;
      phaseGroups[group].push({seed,t,group,p,a,b:action,scheduleGap:Number(lower-base.lower)/Number(q.denominator)});
    }
  }
  for(const rows of Object.values(phaseGroups)){
    assert.equal(rows.length,design.perCell);
    for(const r of rows)console.log(JSON.stringify(r));
  }
} else if(mode==='measure') {
  const [binary,nomPath,begin,end]=args;
  const rows=load(nomPath);assert.equal(rows.length,32);
  assert(+begin>=0&&+begin<+end&&+end<=rows.length);
  const ceilingCaps=[20,25,30,20,28,30,50];
  function shape(c){
    const t=calcTotals(c);let top=0,secured=0;
    for(const [i,cat] of CATEGORIES.entries()){
      const slots=c[cat].filter(v=>v===null).length, rule=BIG_POINT_RULES[cat];
      secured+=t.categoryBigPoints[cat];
      if(rule.type==='sum')top+=rule.points*Number(t.categoryTotals[cat]+slots*ceilingCaps[i]>=rule.threshold);
      else if(rule.type==='filled')top+=rule.points*Number(!c[cat].includes(0));
      else top+=rule.points*(slots+c[cat].filter(v=>v>0).length);
    }
    return [t.totalSmall,secured,top];
  }
  for(let i=+begin;i<+end;i++){
    const {seed,t,group,p,a,b,scheduleGap}=rows[i];
    assert.notEqual(isScratch(a),isScratch(b));
    const aId=actionId(a),bId=actionId(b);
    const diff=(cb,ca)=>shape(cb).map((v,j)=>v-shape(ca)[j]);
    const now=diff(applyScore(p.scorecard,p.currentDice,b),applyScore(p.scorecard,p.currentDice,a));
    function panel(panelBase,count){
      const sums=[0,0,0];let exact=0n,win=0,loss=0,cold=0;
      for(let j=0;j<count;j+=4){
        const cards=[];
        for(let l=j;l<Math.min(j+4,count);l++){
          const stream=fairRollStream(panelBase+32*i+l);
          cards.push(suffixBoundary(p,a,stream,design.tail,guide),suffixBoundary(p,b,stream,design.tail,guide));
        }
        const q=boundaryBatchValues(binary,cards,design.tail);assert.equal(q.denominator,D);
        if(i===+begin&&j===0){
          assert.deepEqual(boundaryBatchValues(binary,cards,design.tail,{mode:'cold'}),q);
          cold+=cards.length;
        }
        for(let k=0;k<cards.length;k+=2){
          const n=q.numerators[k+1]-q.numerators[k];exact+=n;win+=n>0n;loss+=n<0n;
          diff(cards[k+1],cards[k]).forEach((v,f)=>{sums[f]+=v;});
        }
      }
      return {exact:String(exact),count,win,loss,cold,sums};
    }
    const screening=panel(design.diagnostic,design.diagnosticN);
    const evaluation=panel(design.eval,design.evalN);
    console.log(JSON.stringify({seed,t,group,aId,bId,scheduleGap,now,screening,evaluation}));
  }
} else {
  assert.equal(mode,'report');
  const [path]=args;const rows=load(path);assert.equal(rows.length,32);
  assert.equal(new Set(rows.map(r=>r.group+':'+r.seed)).size,rows.length);
  const out={design,cold:0};
  const ev=r=>Number(BigInt(r.evaluation.exact))/Number(D*BigInt(design.evalN));
  const diagnostic=r=>Number(BigInt(r.screening.exact))/Number(D*BigInt(design.diagnosticN));
  for(const r of rows){
    assert.equal(r.evaluation.count,design.evalN);assert.equal(r.screening.count,design.diagnosticN);
    assert(r.evaluation.win+r.evaluation.loss<=design.evalN);
    assert(!phaseGroups[r.group].length||phaseGroups[r.group].at(-1).seed<r.seed);
    phaseGroups[r.group].push(r);
    out.cold+=r.screening.cold+r.evaluation.cold;
  }
  for(const [group,rs] of Object.entries(phaseGroups)){
    assert.equal(rs.length,design.perCell);
    out[group]={n:rs.length,diagnostic:summarize(rs.map(diagnostic)),evaluation:summarize(rs.map(ev)),
      nominateIfPositive:summarize(rs.map(r=>diagnostic(r)>0?ev(r):0)),
      diagnosticsPositive:rs.filter(r=>diagnostic(r)>0).length,
      evaluationPositive:rs.filter(r=>ev(r)>0).length,
      now:rs[0].now.map((_,j)=>rs.reduce((s,r)=>s+r.now[j],0)/rs.length),
      boundary:rs[0].evaluation.sums.map((_,j)=>rs.reduce((s,r)=>s+r.evaluation.sums[j],0)/(rs.length*design.evalN))};
  }
  console.log(JSON.stringify(out,null,2));
}
