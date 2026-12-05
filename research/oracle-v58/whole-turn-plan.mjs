import assert from 'node:assert/strict';
import { CATEGORIES } from '../../src/logic/gameConstants.js';
import { calculateScore } from '../../src/logic/scoring.js';
import { nativeProbe } from './native-tail-probe.mjs';
import { actionId } from './rollout-screen.mjs';

export const diceKey = (dice) => Array.from({ length: 6 }, (_, i) =>
  dice.filter((die) => die === i + 1).length).join('');
export const diceFromKey = (key) => Array.from(key).flatMap((n, i) => Array(Number(n)).fill(i + 1));
const cardKey = (card) => JSON.stringify(CATEGORIES.map((cat) => card[cat]));
const sortIds = (ids) => ids.sort((a,b) => a.localeCompare(b));

function parseAction(raw, scorecard, dice, r) {
  const match = /^score:([0-6]):(0|[1-9][0-9]?)$/.exec(raw);
  if (match) {
    const category = CATEGORIES[Number(match[1])];
    const score = Number(match[2]);
    assert(scorecard[category].includes(null), 'plan scores in a closed category');
    assert.equal(score, calculateScore(category, dice) ?? 0, 'plan score does not match dice');
    return { type: 'SCORE_NOW', category, score, id: 'score:' + category + ':' + score };
  }
  assert(r === 1 || r === 2, 'plan cannot reroll with no rolls left');
  assert.match(raw, /^hold:[0-4]{6}$/);
  const hold = raw.slice(5);
  const held = diceFromKey(hold);
  const full = diceKey(dice);
  assert(held.length <= 4 && Array.from(hold).every((n, i) => Number(n) <= Number(full[i])),
    'plan hold is not a legal proper submultiset');
  return { type: 'REROLL', held: Object.freeze(held), id: raw };
}

// Validate shape, completeness, and legality before consuming any table entry.
// Optimality itself is established by the native Bellman recurrence and parity checks.
export function readLaterRolls(raw, scorecard) {
  assert(Array.isArray(raw) && raw.length === 2, 'whole-turn plan missing two stages');
  return raw.map((stage, r) => {
    assert(stage && typeof stage === 'object' && !Array.isArray(stage));
    const entries = Object.entries(stage);
    assert.equal(entries.length, 252);
    return new Map(entries.map(([hist, actions]) => {
      assert.match(hist, /^[0-5]{6}$/);
      const dice = diceFromKey(hist);
      assert.equal(dice.length, 5);
      assert(Array.isArray(actions) && actions.length && new Set(actions).size === actions.length);
      const moves = actions.map((a) => parseAction(a, scorecard, dice, r));
      const byId = new Map(moves.map((a) => [a.id, a]));
      return [hist, sortIds([...byId.keys()]).map((id) => Object.freeze(byId.get(id)))];
    }));
  });
}
export function bestIds(actions) {
  const best = Object.values(actions).reduce((a,b) => a > b ? a : b);
  return sortIds(Object.keys(actions).filter((k) => actions[k] === best));
}
export function chooseTied(moves, v1) {
  assert(moves.length);
  return v1 && moves.some(({ id }) => id === actionId(v1)) ? v1 : moves[0];
}

export function prepareExactWholeTurn(binary, position, stateCap, timeoutMs) {
  const run = nativeProbe(binary, position, stateCap, timeoutMs, { maxTurns: 10, withPlan: true });
  if (run.status !== 'SOLVED_INTEGER') return run;
  const { laterRolls: raw, ...summary } = run;
  const stages = readLaterRolls(raw, position.scorecard);
  const key = cardKey(position.scorecard);
  const later = (p) => {
    assert(p.rollsRemaining === 0 || p.rollsRemaining === 1);
    assert.equal(cardKey(p.scorecard), key, 'plan cannot be reused after scoring');
    assert(p.currentDice.length === 5 && p.currentDice.every((x) => Number.isInteger(x) && x >= 1 && x <= 6));
    return stages[p.rollsRemaining].get(diceKey(p.currentDice)).slice();
  };
  const firstMoves = bestIds(run.actions).map((id) => Object.freeze(parseAction(
    id.replace(/^score:([^:]+):/, (_, cat) => 'score:' + CATEGORIES.indexOf(cat) + ':'),
    position.scorecard, position.currentDice, 2)));
  const first = (v1) => chooseTied(firstMoves, v1);
  return { ...summary, serializedTableBytes: Buffer.byteLength(JSON.stringify(raw)), first, later };
}
