import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { recommend } from '../../src/logic/oracle/index.js';
import { fairRollStream } from './paired-benchmark.mjs';
import { grade, kind, nominatePosition, nominees } from './nomination-audit.mjs';
import { actionId } from './rollout-screen.mjs';

const ids = ['hold:100000','hold:000000','score:fours:0','score:choice:18','hold:000200'];
const lists = nominees(ids, [ids[1],ids[0],ids[4],ids[2],ids[3]]);
assert.deepEqual(lists.diverse, [ids[1],ids[2],ids[3]]);
const q = Object.fromEntries(ids.map((id,i)=>[id,BigInt(i)]));
const judged = grade(q, 4n, ids[0], [ids[3]]);
assert.equal(judged.hitOptimum,false);
assert.equal(judged.hasStrictGain,true);
assert.equal(judged.regret,0.25);
assert.equal(grade(q,4n,ids[0],[ids[3],ids[4]]).hitOptimum,true);
assert.equal(grade({ ...q, [ids[0]]:4n },4n,ids[0],[]).hasStrictGain,false);
assert.throws(()=>nominees(ids,[...ids,ids[3]]));
assert.throws(()=>grade(q,4n,ids[0],[ids[0]]));
assert.throws(()=>grade(q,4n,ids[0],[ids[3],ids[3]]));

const opening = { scorecard: Object.fromEntries(CATEGORIES.map((cat)=>[cat, Array(4).fill(null)])),
  currentDice:fairRollStream(604999)[0][0], rollsRemaining:2, turnsRemaining:28 };
const nom = nominatePosition(opening);
assert.equal(nom.lower.status,'FEASIBLE_LOWER');
assert.equal(nom.v1[0], actionId(recommend(opening).actions[0]));
assert.equal(nom.lists.diverse.length,3);
assert.deepEqual(new Set(nom.lists.diverse.map(kind)),new Set(['reroll','scratch','score']));

if (process.argv.includes('--frozen')) {
  const report = JSON.parse(readFileSync(new URL('./nomination-audit-results.json',import.meta.url)));
  assert.equal(report.rows.length,report.games*3);
  assert(new Set(report.rows.map((r)=>r.seed)).size===report.games);
  const solved=report.rows.filter((r)=>r.status==='SOLVED_INTEGER');
  for(const row of solved) {
    const exact=Object.fromEntries(Object.entries(row.actionNumerators).map(([id,q])=>[id,BigInt(q)]));
    for (const g of Object.values(row.grades)) {
      assert(g.ids.length<=3);
      assert.deepEqual(g.first,grade(exact,BigInt(row.denominator),row.baseline,g.ids.slice(0,1)));
      assert.deepEqual(g.three,grade(exact,BigInt(row.denominator),row.baseline,g.ids));
    }
  }
  for(const name of ['v1','feasible','diverse']) {
    assert.equal(report.aggregates.all[name+':3'].roots,solved.length);
    assert.equal(report.aggregates.all[name+':3'].hits,solved.filter(r=>r.grades[name].three.hitOptimum).length);
  }
}
console.log('PASS: diverse shortlist, exact ties/gaps, opening legality and result checks requested');
