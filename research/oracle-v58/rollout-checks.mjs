import assert from 'node:assert/strict';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calculateScore } from '../../src/logic/scoring.js';
import { fairRollStream, play } from './paired-benchmark.mjs';
import { actionId, applyScore, pairedRollouts, rolloutScreen, suffixScore } from './rollout-screen.mjs';

const empty = () => Object.fromEntries(CATEGORIES.map((cat) => [cat, Array(4).fill(null)]));
const stream = fairRollStream(588000);
const reference = play(stream, 'v1');
let scorecard = empty();
for (let t = 0; t < 28; t++) {
  for (const [j, { action, dice, id }] of reference.trace[t].entries()) {
    assert.equal(actionId(action), id);
    if (t === 24 || t === 27) {
      // The exact same full-game innovations and deployed V1 policy must
      // yield the full-game result at every tested mid-turn checkpoint.
      const root = { scorecard, currentDice: dice, rollsRemaining: 2 - j, turnsRemaining: 28 - t };
      assert.equal(suffixScore(root, action, stream), reference.totalBig);
    }
  }
  const last = reference.trace[t].at(-1);
  scorecard = applyScore(scorecard, last.dice, last.action);
}

const filled = Object.fromEntries(CATEGORIES.map((cat) => [cat, Array(4).fill(cat === 'choice' ? 20 : 0)]));
filled.fives[3] = null;
const root = { scorecard: filled, currentDice: [1, 1, 1, 1, 1], rollsRemaining: 1, turnsRemaining: 1 };
const zero = { type: 'SCORE_NOW', category: 'fives', score: 0 };
const reroll = { type: 'REROLL', held: [] };
const forcedFuture = (p) => {
  assert.deepEqual(p.currentDice, [5, 5, 5, 5, 5]);
  assert.equal(p.rollsRemaining, 0);
  return { type: 'SCORE_NOW', category: 'fives', score: calculateScore('fives', p.currentDice) };
};
const innovations = structuredClone(stream);
innovations[27][2] = [5, 5, 5, 5, 5];
const prior = structuredClone(root.scorecard);
assert.equal(suffixScore(root, reroll, innovations, forcedFuture), -2);
assert.deepEqual(root.scorecard, prior);
assert.throws(() => suffixScore(root, { type: 'REROLL', held: [2] }, innovations, forcedFuture));
assert.throws(() => suffixScore({ ...root, rollsRemaining: 0 }, reroll, innovations, forcedFuture));
assert.throws(() => pairedRollouts({ ...root, turnsRemaining: 2 }, zero, reroll, 4, 100));

const a = pairedRollouts(root, zero, reroll, 8, 15900000);
assert.deepEqual(pairedRollouts(root, zero, reroll, 8, 15900000), a);
const b = pairedRollouts(root, reroll, zero, 8, 15900000);
assert.deepEqual(b.pairs.map(({ delta }) => delta === 0 ? 0 : -delta), a.pairs.map(({ delta }) => delta));
const self = pairedRollouts(root, reroll, reroll, 8, 15900000);
assert(self.pairs.every(({ delta }) => delta === 0));
assert.equal(rolloutScreen({ ...root, rollsRemaining: 0 }, 8, 15900000).status, 'NO_CHALLENGER');
console.log('PASS: V1 replay at roll checkpoints, conditional rerolls, root immutability and paired symmetry');

// Every roll stage on one fixed V1 game splices to the identical card before
// seven turns remain. An observer on the complete replay checks the boundary
// and verifies that using the untouched dice there gives the same final BP.
{
  const {suffixBoundary}=await import('./rollout-screen.mjs');
  const remaining=7;
  let board=empty(), expectedCard;
  const roots=new Map();
  for(let turn=0;turn<28-remaining;turn++){
    if(turn>=15){
      for(const [j,{action,dice}] of reference.trace[turn].entries()){
        roots.set(2-j,[{scorecard:board,currentDice:dice,rollsRemaining:2-j,turnsRemaining:28-turn},action]);
      }
    }
    const last=reference.trace[turn].at(-1);
    board=applyScore(board,last.dice,last.action); expectedCard=board;
  }
  assert.deepEqual([...roots.keys()].sort(),[0,1,2]);
  for(const [p,forced] of roots.values()){
    const card=suffixBoundary(p,forced,stream,remaining);
    assert.deepEqual(card,expectedCard);
    assert.equal(suffixScore(p,forced,stream,undefined,next=>{
      if(next.turnsRemaining===remaining&&next.rollsRemaining===2)assert.deepEqual(next.scorecard,card);
    }),reference.totalBig);
    assert.throws(()=>suffixBoundary(p,forced,stream,p.turnsRemaining));
  }
}
