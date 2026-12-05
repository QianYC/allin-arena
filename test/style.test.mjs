import assert from 'node:assert/strict';
import test from 'node:test';
import { coachAdvice, computeTableStats, nextTilt, preflopPercentile, STYLE_PRESETS, styleOf } from '../src/style.js';

const legalFree = { canCheck: true, canCall: false, canRaise: true, toCall: 0, minTo: 20, maxTo: 2000, isBet: true, currentBet: 0, pot: 120, stack: 2000 };
const viewOf = (hole, board, street, extra = {}) => ({
  handNo: 3,
  street,
  board,
  pot: 120,
  bigBlind: 20,
  smallBlind: 10,
  log: [],
  players: [
    { seat: 0, name: '你', stack: 2000, bet: 0, inHand: true, folded: false, hole: null },
    { seat: 1, name: 'AI', model: 'm', stack: 2000, bet: 0, inHand: true, folded: false, hole, ...extra },
  ],
});
const ai = (preset, over = {}) => ({ seat: 1, name: 'AI', model: 'm', style: { preset, ...over } });

test('preflop ranking: premium hands on top, junk at the bottom', () => {
  assert.ok(preflopPercentile(['As', 'Ah']) < 0.01);
  assert.ok(preflopPercentile(['As', 'Ks']) < preflopPercentile(['As', 'Kd']));
  assert.ok(preflopPercentile(['Qs', 'Jh']) < 0.3);
  assert.ok(preflopPercentile(['7d', '2c']) > 0.9);
});

test('every preset is complete and overrides / tilt apply', () => {
  for (const [k, p] of Object.entries(STYLE_PRESETS)) for (const f of ['vpip', 'pfr', 'agg', 'bluff', 'cbet', 'slow', 'call', 'risk', 'tilt', 'label', 'desc', 'sizing']) assert.ok(p[f] !== undefined, `${k}.${f}`);
  assert.equal(styleOf(ai('tag', { bluff: 0.5 })).bluff, 0.5);
  assert.ok(styleOf(ai('tag'), 1).bluff > styleOf(ai('tag')).bluff, 'tilt makes her bluff more');
  assert.equal(styleOf({ style: { preset: 'nope' } }), null);
});

test('same spot, different styles: a maniac bluffs air, a nit gives up', () => {
  const view = viewOf(['7c', '2d'], ['As', 'Kh', '9s'], 'flop');
  const maniac = coachAdvice(ai('maniac'), legalFree, view, { r: 0.3 });
  const nit = coachAdvice(ai('nit'), legalFree, view, { r: 0.3 });
  assert.ok(['raise', 'allin'].includes(maniac.advice.action), `maniac: ${maniac.advice.action}`);
  assert.equal(nit.advice.action, 'check');
  assert.match(maniac.text, /疯子/);
  assert.match(maniac.text, /随机数：0\.30/);
});

test('slow-play is a dice roll for a trapper', () => {
  const view = viewOf(['As', 'Ad'], ['Ac', 'Ah', '7d'], 'flop');
  assert.equal(coachAdvice(ai('trapper'), legalFree, view, { r: 0.1 }).advice.action, 'check');
  assert.ok(['raise', 'allin'].includes(coachAdvice(ai('trapper'), legalFree, view, { r: 0.9 }).advice.action));
});

test('short stack switches to push / fold', () => {
  const view = viewOf(['Ah', 'Kd'], [], 'preflop', { stack: 150 });
  const legal = { ...legalFree, canCheck: false, canCall: true, toCall: 20, currentBet: 20, isBet: false, minTo: 40, maxTo: 150, stack: 150 };
  const c = coachAdvice(ai('lag'), legal, view, { r: 0.5 });
  assert.equal(c.advice.action, 'allin');
  assert.match(c.text, /全下或弃牌/);
});

test('a reader bluffs a nit but not a calling station', () => {
  const view = viewOf(['7c', '2d'], ['As', 'Kh', '9s'], 'flop');
  const nit = { 0: { hands: 20, vpip: 12, pfr: 8, aggression: 0.8, sawFlopPct: 10, wtsd: 20, won: 1 } };
  const station = { 0: { hands: 20, vpip: 55, pfr: 5, aggression: 0.4, sawFlopPct: 60, wtsd: 60, won: 3 } };
  assert.equal(coachAdvice(ai('reader'), legalFree, view, { r: 0.45 }).advice.action, 'check', 'no reads: base bluff 30%');
  const vsNit = coachAdvice(ai('reader'), legalFree, view, { r: 0.45, stats: nit });
  assert.ok(['raise', 'allin'].includes(vsNit.advice.action), `vs nit: ${vsNit.advice.action}`);
  assert.match(vsNit.text, /很紧/);
  const vsStation = coachAdvice(ai('reader'), legalFree, view, { r: 0.2, stats: station });
  assert.equal(vsStation.advice.action, 'check');
  assert.match(vsStation.text, /跟注站/);
  assert.match(coachAdvice(ai('reader'), legalFree, view, { r: 0.5, stats: { 0: { ...nit[0], hands: 2 } } }).text, /数据还不够/);
});

test('table stats from hand records', () => {
  const rec = {
    log: [
      { street: 'preflop', seat: 0, action: 'sb' },
      { street: 'preflop', seat: 1, action: 'bb' },
      { street: 'preflop', seat: 2, action: 'raise' },
      { street: 'preflop', seat: 0, action: 'call' },
      { street: 'preflop', seat: 1, action: 'fold' },
      { street: 'flop', seat: 0, action: 'check' },
      { street: 'flop', seat: 2, action: 'bet' },
      { street: 'flop', seat: 0, action: 'call' },
    ],
    result: { pots: [{ winners: [2] }], reveals: [{ seat: 0 }, { seat: 2 }] },
  };
  const s = computeTableStats([rec]);
  assert.equal(s[2].vpip, 100);
  assert.equal(s[2].pfr, 100);
  assert.equal(s[1].vpip, 0, 'posting the big blind is not voluntary');
  assert.equal(s[0].vpip, 100);
  assert.equal(s[0].pfr, 0);
  assert.equal(s[2].wtsd, 100);
});

test('tilt rises after a big loss and cools down', () => {
  const hot = nextTilt(0, { lostShare: 0.8, susceptibility: 0.8 });
  assert.ok(hot > 0.5);
  assert.equal(nextTilt(0, { lostShare: 0.8, susceptibility: 0 }), 0);
  assert.ok(nextTilt(hot, {}) < hot);
});
