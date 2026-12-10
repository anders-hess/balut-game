import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scoringNominees } from './scoring-nomination.mjs';
const a={id:'a',type:'SCORE_NOW',score:4},b={id:'b',type:'SCORE_NOW',score:8};
const scratch={id:'s',type:'SCORE_NOW',score:0},hold={id:'h',type:'REROLL'};
assert.deepEqual(scoringNominees([hold,a,scratch,b],'a'),{original:null,scoreOnly:b,reason:'NEWLY_ELIGIBLE'});
assert.deepEqual(scoringNominees([b,hold,scratch,a],'a'),{original:b,scoreOnly:b,reason:'ALREADY_ELIGIBLE'});
assert.equal(scoringNominees([b,hold,scratch,a],'s').reason,'BASELINE_NOT_POSITIVE_SCORE');
assert.equal(scoringNominees([hold,scratch,a],'a').reason,'NO_POSITIVE_SCORE_ALTERNATIVE');
assert.throws(()=>scoringNominees([a],'h'));
if(process.argv.includes('--frozen')){
  const r=JSON.parse(readFileSync(new URL('./scoring-nomination-results.json',import.meta.url)));
  assert.equal(r.boundary.length,15);assert.equal(r.midgame.length,32);
  for(const name of ['boundary','midgame']){
    const rows=r[name];
    assert.equal(r.summary[name].oldCoverage,rows.filter(x=>x.original).length);
    assert.equal(r.summary[name].newCoverage,rows.filter(x=>x.scoreOnly).length);
    for(const x of rows){
      if(x.original)assert.equal(x.original,x.scoreOnly);
      if(x.scoreOnly){
        assert.match(x.scoreOnly,/:([1-9][0-9]?)$/);
        assert.equal(x.gate.nominee,x.scoreOnly);
        assert.notEqual(x.baseline,x.scoreOnly);
      }
      if(x.replay){
        assert.equal(x.reason,'NEWLY_ELIGIBLE');
        assert.equal(x.replay.n,512);
        assert.equal(x.replay.wins+x.replay.ties+x.replay.losses,512);
        assert(x.replay.seed>x.gate.extraSeed+512);
      }
    }
  }
}
console.log('PASS: positive-category nomination, unchanged existing nominee and fresh replay accounting');
