import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { evaluate } from './action-bellman.mjs';
import { mathematicalReport, estimatedReport, estimatedReports, renderDanish } from './action-impact-report.mjs';

const file=name=>JSON.parse(readFileSync(new URL('./'+name+'-results.json',import.meta.url)));
const fourteen=file('fourteen-turn-holdout');
const example=fourteen.rows.find(r=>r.seed===236001002);
const opening={scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,Array(4).fill(null)])),
  currentDice:[4,4,5,6,6],rollsRemaining:1,turnsRemaining:28};
const d=n=>BigInt(n.numerator);
const small=(p,s)=>({ ...p, currentDice:s });

test('all exact reference actions, rational values and per-action differences are kept',()=>{
  let n=0;
  for(const name of ['fourteen-turn-holdout','choice25-stop-audit']){
    const base=file(name);
    for(const {seed,result} of file(name+'-reference').rows){
      const p=base.rows.find(r=>r.seed===seed).position;
      const out=mathematicalReport(p,result);
      assert.equal(out.method,'exact');
      const best=Object.values(result.actions).map(BigInt).reduce((a,b)=>a>b?a:b);
      for(const row of out.rows){
        const q=BigInt(result.actions[row.id]);
        assert.equal(d(row.finalBP[0]),q);
        assert.equal(d(row.finalBP[1]),q);
        assert.equal(row.finalBP[0].denominator,result.denominator);
        assert.equal(d(row.gapToBestBP[0]),best-q);
        assert.equal(d(row.gapToBestBP[1]),best-q);
        assert.equal(row.proof,q===best?'optimal':'suboptimal');
        n++;
      }
      assert.equal(out.rows.length,Object.keys(result.actions).length);
    }
  }
  assert.equal(n,306);
});
test('native example exposes expected benefit of Choice 25 vs holding',()=>{
  const out=mathematicalReport(example.position,example.result);
  assert.deepEqual(out.certifiedBest,['score:choice:25']);
  const hold=out.rows.find(x=>x.id==='hold:000202');
  assert.equal(hold.kind,'hold');
  assert.deepEqual(hold.held,[4,4,6,6]);
  assert.match(renderDanish(out),/Behold 4, 4, 6, 6 \| .* \| 0,05 \|/);
});
test('exact ties and negative expected totals have honest labels',()=>{
  const position={...opening,scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,[0,0,0,c==='fours'?null:0]]))};
  const out=mathematicalReport(position);
  assert.equal(out.method,'exact');
  assert(out.rows.length>1);
  assert.equal(out.certifiedBest.length,out.rows.length);
  assert(out.rows.every(x=>!x.unique&&d(x.gapToBestBP[0])===0n));
  assert.match(renderDanish(out),/-2,00/);
});
test('intervals enclosing other options do not imply certification; bounds round outward',()=>{
  const b=evaluate({...opening,lookahead:1});
  const out=mathematicalReport(opening,b);
  assert.equal(out.method,'bounded');
  assert.equal(out.rows.length,b.actions.length);
  assert.equal(out.certifiedBest.length,0);
  assert(out.rows.some(x=>x.proof==='unresolved'));
  assert.match(renderDanish(out),/Matematiske grænser, ikke et estimat/);
  const a=b.actions.find(x=>x.lower===-2n*b.denominator), lower=a.lower*1000n/b.denominator+1n, upper=lower+1n;
  const custom={...b,denominator:b.denominator*1000n,
    actions:b.actions.map(x=>({...x,lower:x.lower*1000n,upper:x.upper*1000n}))};
  const row=custom.actions.find(x=>x.id===a.id);
  row.lower=lower*b.denominator;
  row.upper=upper*b.denominator;
  const rendered=renderDanish(mathematicalReport(opening,custom));
  assert.match(rendered, /-2,00 til -1,99/);
});
test('rounding never changes ordering or turns a small exact gap into a tie',()=>{
  const b=evaluate({...opening,lookahead:1});
  const a=b.actions[0].id, c=b.actions[1].id;
  const r={status:'EXACT',denominator:1000n,actions:Object.fromEntries(b.actions.map(x=>
    [x.id,x.id===a?1001n:x.id===c?1000n:999n]))};
  const out=mathematicalReport(opening,r);
  assert.deepEqual(out.certifiedBest,[a]);
  assert.equal(out.rows[0].id,a);
  assert.equal(out.rows[1].id,c);
  assert.match(renderDanish(out),/1,00 \| <0,01/);
});
test('missing, duplicate, inconsistent and nonlegal scores fail closed',()=>{
  const b=evaluate({...opening,lookahead:1});
  const {actions}=b;
  for(const list of [actions.slice(1),[...actions,actions[0]],
    [{...actions[0],id:'score:never:29'},...actions.slice(1)],
    [{...actions[0],lower:actions[0].upper+1n},...actions.slice(1)]])
    assert.throws(()=>mathematicalReport(opening,{...b,actions:list}));
});
test('one remaining legal action can be certified without an imaginary rival',()=>{
  const position={...opening,rollsRemaining:0,turnsRemaining:1,
    scorecard:Object.fromEntries(CATEGORIES.map(c=>[c,[0,0,0,c==='fours'?null:0]]))};
  const out=mathematicalReport(position);
  assert.equal(out.rows.length,1);
  assert.equal(out.rows[0].unique,true);
  assert.equal(d(out.rows[0].gapToBestBP[0]),0n);
});
test('estimates import no claims of optimality and cover every legal hold and score',()=>{
  const options={samples:16,seed:280000000};
  const p=small(example.position,[4,4,5,6,6]);
  const out=estimatedReport(p,options);
  assert.deepEqual(out,estimatedReport(p,options));
  assert.deepEqual(out.rows.map(r=>r.id).sort(),evaluate({...p,lookahead:1}).actions.map(a=>a.id).sort());
  assert.equal(out.continuation,'v1');
  assert.equal(out.certifiedBest.length,0);
  assert(out.rows.some(x=>x.gapPairedNominal95&&x.gapPairedNominal95[0]<0&&x.gapPairedNominal95[1]>0));
  assert.doesNotMatch(renderDanish(out),/\(optimalt\)/);
});

test('nested budgets reproduce standalone estimates with identical stream prefixes',()=>{
  const budgets=[4,8,16],seed=291000000;
  const p={...example.position,rollsRemaining:0};
  assert.deepEqual(estimatedReports(p,{budgets,seed}),
    budgets.map(samples=>estimatedReport(p,{samples,seed})));
  assert.throws(()=>estimatedReports(p,{budgets:[8,4],seed}));
  assert.throws(()=>estimatedReports(p,{budgets:[4,4],seed}));
});

test('hybrid report shows all actions but does not call estimates exact',async()=>{
  const {hybridActionReport}=await import('./hybrid-action-report.mjs');
  const p={...example.position,rollsRemaining:0};
  const lookup=(cards,t)=>({denominator:7776n**BigInt(3*t),numerators:cards.map(()=>0n)});
  const opts={tail:4,samples:4,seed:298000000,lookup};
  const r=hybridActionReport(p,opts);
  assert.equal(r.method,'estimated');
  assert.equal(r.exactTailTurns,4);
  assert.deepEqual(r.rows.map(x=>x.id).sort(),evaluate({...p,lookahead:1}).actions.map(a=>a.id).sort());
  assert.equal(r.leadingEstimateIds.length,r.rows.length);
  assert.equal(r.certifiedBest.length,0);
  assert.match(renderDanish(r),/Estimat med v1 frem til de sidste 4 ture/);
  assert.doesNotMatch(renderDanish(r),/\(optimalt\)/);
  assert.throws(()=>hybridActionReport(p,{...opts,lookup:()=>({denominator:1n,numerators:[]})}));
});
