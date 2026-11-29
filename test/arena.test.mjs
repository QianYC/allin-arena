import assert from 'node:assert/strict';
import test from 'node:test';
import { aggregate, analyzeHand, buildSummary, costOf, heroEquity, highlights, leaderboardMarkdown, meanCI, outageHand } from '../src/arena-stats.js';

// Synthetic arena records: seats 1..3, blinds 10/20.
const base = (over) => ({
  type: 'hand',
  bb: 20,
  names: { 1: 'A', 2: 'B', 3: 'C' },
  keys: { 1: 'a', 2: 'b', 3: 'c' },
  models: { 1: 'm-a', 2: 'm-b', 3: 'm-c' },
  ...over,
});
const e = (street, seat, action, amount = 0, extra = {}) => ({ street, seat, action, amount, ...extra });

// Hand 1: A raises, B calls, C folds. Flop: A c-bets, B calls. Turn: A bluffs with 7-2 offsuit on a dry board, B folds.
const bluffWin = base({
  holesBySeat: { 1: ['7c', '2d'], 2: ['Qs', 'Jh'], 3: ['3c', '4c'] },
  board: ['Ah', 'Kd', '9s', 'Ts'],
  log: [e('preflop', 2, 'sb', 10), e('preflop', 3, 'bb', 20), e('preflop', 1, 'raise', 60, { ms: 1000 }), e('preflop', 2, 'call', 60, { ms: 3000 }), e('preflop', 3, 'fold', 0, { ms: 500 }), e('flop', 2, 'check'), e('flop', 1, 'bet', 80, { ms: 2000 }), e('flop', 2, 'call', 80), e('turn', 2, 'check'), e('turn', 1, 'bet', 200, { allIn: false }), e('turn', 2, 'fold')],
  result: { pots: [{ amount: 300, winners: [1] }], reveals: [], net: { 1: 160, 2: -140, 3: -20 }, won: { 1: 300 }, showdown: false },
  usage: { 1: { input: 1000, output: 100, reasoning: 0, cached: 400, calls: 3, failed: 0 }, 2: { input: 2000, output: 50, calls: 4, failed: 1 } },
});

// Hand 2: B bluffs the river with 3-high and gets called by C, who wins at showdown. A folds preflop (fallback).
const bluffCaught = base({
  holesBySeat: { 1: ['9c', '9d'], 2: ['3h', '2h'], 3: ['Ac', 'Qd'] },
  board: ['As', 'Kc', '8d', '7s', '5c'],
  log: [e('preflop', 3, 'sb', 10), e('preflop', 1, 'bb', 20), e('preflop', 2, 'call', 20), e('preflop', 3, 'call', 10), e('preflop', 1, 'fold', 0, { fallback: true, ms: 40000 }), e('flop', 3, 'check'), e('flop', 2, 'check'), e('turn', 3, 'check'), e('turn', 2, 'check'), e('river', 3, 'check'), e('river', 2, 'bet', 100, { allIn: true }), e('river', 3, 'call', 100)],
  result: { pots: [{ amount: 260, winners: [3] }], reveals: [{ seat: 2 }, { seat: 3 }], net: { 1: -20, 2: -120, 3: 140 }, won: { 3: 260 }, showdown: true },
});

test('heroEquity is exact on the river and deterministic before it', () => {
  assert.equal(heroEquity(['As', 'Ah'], ['Ad', 'Ac', 'Ks', '2h', '3d']), 1); // quads with an ace kicker cannot lose
  const a = heroEquity(['7c', '2d'], ['Ah', 'Kd', '9s', 'Ts']);
  assert.equal(a, heroEquity(['7c', '2d'], ['Ah', 'Kd', '9s', 'Ts']));
  assert.ok(a < 0.2, `7-2 on A-K-9-T should be far behind, got ${a}`);
  assert.ok(heroEquity(['Ac', 'Ad'], ['Kh', '8s', '2d']) > 0.85);
  assert.equal(heroEquity(null, []), null);
});

test('analyzeHand: VPIP, PFR, c-bet, bluffs, fold to bet', () => {
  const f = analyzeHand(bluffWin);
  assert.equal(f[1].vpip, true);
  assert.equal(f[1].pfr, true);
  assert.equal(f[1].cbetOpp, true);
  assert.equal(f[1].cbet, true);
  assert.equal(f[1].lateAggression, 1);
  assert.equal(f[1].bluffs, 1);
  assert.equal(f[1].bluffWon, true);
  assert.equal(f[1].bluffCaught, false);
  assert.equal(f[2].vpip, true);
  assert.equal(f[2].pfr, false);
  assert.equal(f[2].facingBet, 2);
  assert.equal(f[2].foldsToBet, 1);
  assert.equal(f[3].vpip, false, 'posting the big blind is not VPIP');
  assert.equal(f[3].sawFlop, false);
  assert.equal(f[1].net, 160);
  assert.deepEqual(f[1].decisionMs, [1000, 2000]);
});

test('analyzeHand: a caught bluff and fallbacks', () => {
  const f = analyzeHand(bluffCaught);
  assert.equal(f[2].bluffs, 1);
  assert.equal(f[2].bluffCaught, true);
  assert.equal(f[2].bluffWon, false);
  assert.equal(f[2].allIn, true);
  assert.equal(f[3].showdown, true);
  assert.equal(f[3].won, true);
  assert.equal(f[1].fallbacks, 1);
  assert.deepEqual(f[1].decisionMs, [], 'fallback decisions do not count for decision time');
  assert.equal(f[1].cbetOpp, false);
});

test('a value bet is not a bluff', () => {
  const rec = base({
    holesBySeat: { 1: ['Ah', 'Ad'], 2: ['7c', '2d'], 3: ['3c', '4c'] },
    board: ['As', 'Kc', '8d', '7s', '5c'],
    log: [e('river', 1, 'bet', 100), e('river', 2, 'fold')],
    result: { pots: [{ amount: 200, winners: [1] }], reveals: [], net: { 1: 100, 2: -100, 3: 0 }, won: { 1: 200 }, showdown: false },
  });
  assert.equal(analyzeHand(rec)[1].bluffs, 0);
  assert.equal(analyzeHand(rec)[1].lateAggression, 1);
});

test('meanCI', () => {
  const ci = meanCI([1, 2, 3, 4, 5]);
  assert.equal(ci.mean, 3);
  assert.ok(Math.abs(ci.sd - Math.sqrt(2.5)) < 1e-9);
  assert.ok(ci.lo < 3 && ci.hi > 3);
  assert.equal(meanCI([7]).lo, null);
  assert.equal(meanCI([]).n, 0);
});

test('costOf uses the price table, null without one', () => {
  assert.equal(costOf('m', { input: 1e6, output: 1e6, cached: 0 }, { m: { input: 3, output: 15 } }), 18);
  assert.equal(costOf('m', { input: 1e6, output: 0, cached: 5e5 }, { m: { input: 2, output: 10, cached: 0.2 } }), 1.1);
  assert.equal(costOf('x', { input: 1, output: 1 }, { m: { input: 1, output: 1 } }), null);
  assert.equal(costOf('m', { input: 1, output: 1 }, null), null);
});

test('aggregate: per character totals, bb/100, sorted by bb/100', () => {
  const rows = aggregate([{ type: 'meta' }, bluffWin, bluffCaught], { prices: { 'm-a': { input: 1, output: 10 } } });
  assert.deepEqual(rows.map((r) => r.id), ['a', 'c', 'b']);
  const a = rows.find((r) => r.id === 'a');
  assert.equal(a.hands, 2);
  assert.equal(a.net, 140);
  assert.equal(a.bb100, 350); // (8 - 1) / 2 hands * 100
  assert.equal(a.vpip, 50);
  assert.equal(a.pfr, 50);
  assert.equal(a.cbetPct, 100);
  assert.equal(a.bluffs, 1);
  assert.equal(a.bluffSuccess, 1);
  assert.equal(a.fallbacks, 1);
  assert.equal(a.avgDecisionMs, 1500);
  assert.equal(a.tokens.total, 1100);
  assert.equal(a.costUSD, 0.002); // (600 fresh + 400 cached) * $1 + 100 * $10, per million
  assert.equal(a.biggestPot, 300);
  const b = rows.find((r) => r.id === 'b');
  assert.equal(b.caughtBluffing, 1);
  assert.equal(b.foldToBetPct, 50);
  assert.equal(b.failedCalls, 1);
  assert.equal(b.costUSD, null);
  const c = rows.find((r) => r.id === 'c');
  assert.equal(c.showdownWinPct, 100);
  assert.equal(c.wtsd, 100);
});

test('aggregate: tournament places', () => {
  const rows = aggregate([bluffWin], { tournaments: [{ places: { a: 1, b: 2, c: 3 } }, { places: { a: 3, b: 1, c: 2 } }] });
  const a = rows.find((r) => r.id === 'a');
  assert.equal(a.tournaments, 2);
  assert.equal(a.avgPlace, 2);
  assert.equal(a.wins, 1);
});

test('highlights and markdown', () => {
  const summary = buildSummary([bluffWin, bluffCaught], { runId: 't', mode: 'cash', style: 'off', tools: 'off' });
  const tags = Object.fromEntries(summary.highlights.map((h) => [h.tag, h.id]));
  assert.equal(tags['最会赢'], 'a');
  assert.equal(tags['最常被抓包'], 'b');
  assert.equal(tags['诈唬之王'], undefined, 'A and B bluffed equally often: nobody stands out');
  assert.equal(tags['最费 token'], 'b');
  assert.equal(summary.totals.hands, 2);
  const md = leaderboardMarkdown(summary);
  assert.match(md, /LLM Poker Arena — 3 models, 2 hands/);
  assert.match(md, /\| 1 \| A \| `m-a` \|/);
  assert.match(md, /最常被抓包/);
  assert.ok(!/undefined|NaN/.test(md), md);
  assert.deepEqual(highlights([]), []);
});

test('outage hands are left out of the summary', () => {
  const log = [e('preflop', 1, 'fold', 0, { fallback: true }), e('preflop', 2, 'fold', 0, { fallback: true }), e('preflop', 3, 'call', 0, { fallback: true }), e('flop', 3, 'check')];
  const outage = base({ holesBySeat: {}, board: [], log, result: { pots: [{ amount: 30, winners: [3] }], reveals: [], net: { 1: 0, 2: -10, 3: 10 }, won: { 3: 30 } } });
  assert.equal(outageHand(outage), true);
  assert.equal(outageHand(bluffCaught), false, 'one fallback is the model failing, not an outage');
  const s = buildSummary([bluffWin, outage]);
  assert.equal(s.totals.hands, 1);
  assert.equal(s.totals.excludedHands, 1);
  assert.match(leaderboardMarkdown(s), /另有 1 手/);
});
