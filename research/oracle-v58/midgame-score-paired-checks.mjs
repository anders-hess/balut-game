import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calculateScore } from '../../src/logic/scoring.js';
import { makeDeepSolver } from './deep-paired-benchmark.mjs';
import { pairedScoring } from './midgame-score-paired.mjs';
import { actionId } from './rollout-screen.mjs';
const [native] = process.argv.slice(2);
if (native && native !== '--frozen') {
  const mock = (seed)=>{
    let screened=null, called=0;
    return {
      choose(p,v1){
        assert(p.turnsRemaining>=11&&p.turnsRemaining<=19);
        called++;
        if(screened||v1.type!=='SCORE_NOW'||!(v1.smallPoints>0))return null;
        const cat=CATEGORIES.find((c)=>c!==v1.category&&p.scorecard[c].includes(null)&&calculateScore(c,p.currentDice)>0);
        if(!cat)return null;
        const move={type:'SCORE_NOW',category:cat,score:calculateScore(cat,p.currentDice)};
        screened={position:p,baseline:actionId(v1),screen:{chosen:actionId(move)}};
        return move;
      },
      diagnostic:()=>({seed,called,screened}),
    };
  };
  const common=makeDeepSolver(native,100000,12000);
  const x=pairedScoring(common,1,610000,mock);
  assert(x.pairs[0].changed,'must exercise a genuine scored branch');
  assert(x.pairs[0].diagnostic.called);
  assert.deepEqual(x.phaseMetrics.midScore.early,x.phaseMetrics.tail7.early);
  assert.equal(x.pairs[0].jointFailures,0);
  const y=pairedScoring(common,1,610000,()=>({choose:()=>null,diagnostic:()=>({screened:null})}));
  assert.equal(y.pairs[0].scores.midScore,y.pairs[0].scores.tail7);
  assert.deepEqual(y.deepRoutes.midScore,y.deepRoutes.tail7);
}
if (process.argv.includes('--frozen')){
  const r=JSON.parse(readFileSync(new URL('./midgame-score-paired-results.json',import.meta.url)));
  assert.equal(r.games,24);
  assert.equal(r.seedBase,610000);
  assert.equal(r.stateCap,100000);
  assert.equal(r.timeoutMs,12000);
  assert.deepEqual(r.pairs.map(({seed})=>seed),Array.from({length:24},(_,i)=>610000+i));
  for(const p of r.pairs){
    if (!p.changed&&!p.jointFailures) assert.equal(p.scores.midScore,p.scores.tail7);
    for(const arm of ['v1','tail7','midScore']) {
      assert.equal(Object.values(p.byCategory[arm]).reduce((a,b)=>a+b,0),p.scores[arm]);
    }
    const s=p.diagnostic.screened;
    if(s){
      assert([11,14,17,19].includes(s.position.turnsRemaining));
      assert(s.baseline.startsWith('score:')&&s.nominee.startsWith('score:'));
      assert(!s.baseline.endsWith(':0')&&!s.nominee.endsWith(':0'));
      assert(s.screen.trajectories<=128);
      assert.equal(p.changed,s.screen.chosen!==s.baseline);
      if(p.changed) assert(s.screen.confirmed.approx95[0]>0 && s.screen.confirmed.mean>=0.1);
    }
  }
  for(const [key,c] of Object.entries(r.comparisons)){
    const [a,b]=key.split('_vs_');
    const d=r.pairs.map(({scores})=>scores[a]-scores[b]);
    assert.equal(d.reduce((s,v)=>s+v,0)/r.games,c.mean);
    assert.equal(d.filter(v=>v>0).length,c.wins);
    assert.equal(d.filter(v=>v===0).length,c.ties);
    assert.equal(d.filter(v=>v<0).length,c.losses);
  }
}
console.log('PASS: scored-branch replay, sparse isolation, exact-tail parity and requested artifact checks');
