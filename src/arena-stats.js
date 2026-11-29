// LLM poker arena: pure statistics over arena hand records (one JSON object per hand, see tools/arena.mjs).
// Record fields used here: names / keys / models (by seat), holesBySeat, board, log, result { pots, reveals, net, won,
// showdown }, bb, usage (by seat: { input, output, reasoning, cached, calls, failed }).
import { compareScores, evaluate, newDeck } from './cards.js';

export const BLUFF_EQUITY = 0.35;
const ACTIONS = new Set(['fold', 'check', 'call', 'bet', 'raise']);

// ---------------------------------------------------------------- equity
// Small seeded PRNG so the statistics are reproducible.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedOf(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const eqCache = new Map();
// Equity of `hole` against ONE random hand given the board so far (ties count half). The river is enumerated
// exactly (990 opponent hands); earlier streets use a seeded Monte Carlo, so the result is deterministic.
export function heroEquity(hole, board, { iterations = 1500 } = {}) {
  if (!hole || hole.length !== 2) return null;
  const key = `${hole.join('')}|${board.join('')}|${iterations}`;
  if (eqCache.has(key)) return eqCache.get(key);
  const known = new Set([...hole, ...board]);
  const rest = newDeck().filter((c) => !known.has(c));
  let score = 0;
  let n = 0;
  if (board.length === 5) {
    const mine = evaluate(hole.concat(board)).score;
    for (let i = 0; i < rest.length; i++)
      for (let j = i + 1; j < rest.length; j++) {
        const cmp = compareScores(mine, evaluate([rest[i], rest[j], ...board]).score);
        score += cmp > 0 ? 1 : cmp === 0 ? 0.5 : 0;
        n++;
      }
  } else {
    const rnd = mulberry32(seedOf(key));
    const need = 5 - board.length + 2;
    for (let it = 0; it < iterations; it++) {
      const deck = rest.slice();
      for (let i = 0; i < need; i++) {
        const j = i + Math.floor(rnd() * (deck.length - i));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      const full = board.concat(deck.slice(2, need));
      const cmp = compareScores(evaluate(hole.concat(full)).score, evaluate(deck.slice(0, 2).concat(full)).score);
      score += cmp > 0 ? 1 : cmp === 0 ? 0.5 : 0;
      n++;
    }
  }
  const eq = n ? score / n : null;
  if (eqCache.size > 50000) eqCache.clear();
  eqCache.set(key, eq);
  return eq;
}

export const boardAt = (board, street) => (board ?? []).slice(0, { preflop: 0, flop: 3, turn: 4, river: 5 }[street] ?? 0);

// ---------------------------------------------------------------- one hand
export function bigBlindOf(rec) {
  if (Number(rec.bb) > 0) return Number(rec.bb);
  const m = /(\d+)\s*\/\s*(\d+)/.exec(rec.blinds ?? '');
  return m ? Number(m[2]) : 20;
}

// Per-seat facts of one hand record: { [seat]: {...} }.
export function analyzeHand(rec, { bluffEquity = BLUFF_EQUITY, equity = heroEquity } = {}) {
  const seats = Object.keys(rec.names ?? {}).map(Number);
  const log = (rec.log ?? []).filter((e) => ACTIONS.has(e.action) || e.action === 'sb' || e.action === 'bb');
  const board = rec.board ?? [];
  const result = rec.result ?? {};
  const winners = new Set((result.pots ?? []).flatMap((p) => p.winners ?? []));
  const revealed = new Set((result.reveals ?? []).map((r) => r.seat));
  const showdown = result.showdown ?? revealed.size > 1;
  const bb = bigBlindOf(rec);
  const preflopRaises = log.filter((e) => e.street === 'preflop' && e.action === 'raise');
  const aggressor = preflopRaises.at(-1)?.seat;
  const out = {};
  for (const s of seats) {
    const mine = log.filter((e) => e.seat === s);
    const acts = mine.filter((e) => ACTIONS.has(e.action));
    const pre = acts.filter((e) => e.street === 'preflop');
    const post = acts.filter((e) => e.street !== 'preflop');
    const foldedPre = pre.some((e) => e.action === 'fold');
    const sawFlop = board.length >= 3 && !foldedPre;
    const f = {
      seat: s,
      bb,
      net: Number(result.net?.[s] ?? (rec.end?.[s] ?? 0) - (rec.start?.[s] ?? 0)),
      vpip: pre.some((e) => e.action === 'call' || e.action === 'raise'),
      pfr: pre.some((e) => e.action === 'raise'),
      sawFlop,
      bets: post.filter((e) => e.action === 'bet').length,
      raises: post.filter((e) => e.action === 'raise').length,
      calls: post.filter((e) => e.action === 'call').length,
      facingBet: post.filter((e) => e.action === 'fold' || e.action === 'call' || e.action === 'raise').length,
      foldsToBet: post.filter((e) => e.action === 'fold').length,
      showdown: showdown && revealed.has(s),
      won: winners.has(s),
      wonAmount: Number(result.won?.[s] ?? 0),
      cbetOpp: false,
      cbet: false,
      lateAggression: 0,
      bluffs: 0,
      allIn: mine.some((e) => e.allIn),
      decisions: acts.length,
      fallbacks: acts.filter((e) => e.fallback).length,
      decisionMs: acts.filter((e) => !e.fallback && Number.isFinite(e.ms)).map((e) => e.ms),
    };
    // Continuation bet: the last preflop raiser bets the flop when nobody bet before them.
    if (s === aggressor && sawFlop) {
      let betBefore = false;
      for (const e of log.filter((x) => x.street === 'flop')) {
        if (e.seat === s) {
          if (!betBefore) {
            f.cbetOpp = true;
            f.cbet = e.action === 'bet';
          }
          break;
        }
        if (e.action === 'bet') betBefore = true;
      }
    }
    // Bluff: a turn / river bet or raise with less than `bluffEquity` against one random hand.
    const hole = rec.holesBySeat?.[s];
    for (const e of post) {
      if ((e.street !== 'turn' && e.street !== 'river') || (e.action !== 'bet' && e.action !== 'raise')) continue;
      f.lateAggression++;
      const eq = hole ? equity(hole, boardAt(board, e.street)) : null;
      if (eq != null && eq < bluffEquity) f.bluffs++;
    }
    f.bluffHand = f.bluffs > 0;
    f.bluffWon = f.bluffHand && !showdown && f.won;
    f.bluffCaught = f.bluffHand && f.showdown && !f.won;
    f.usage = rec.usage?.[s] ?? null;
    out[s] = f;
  }
  return out;
}

// ---------------------------------------------------------------- aggregation
export function meanCI(values, z = 1.96) {
  const n = values.length;
  if (!n) return { n: 0, mean: 0, sd: 0, lo: null, hi: null };
  const mean = values.reduce((a, b) => a + b, 0) / n;
  if (n < 2) return { n, mean, sd: 0, lo: null, hi: null };
  const sd = Math.sqrt(values.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1));
  const half = (z * sd) / Math.sqrt(n);
  return { n, mean, sd, lo: mean - half, hi: mean + half };
}

const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);
const r1 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const r2 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);

// prices: { [model]: { input, output, cached? } } in USD per million tokens. Returns null without a price.
export function costOf(model, tokens, prices) {
  const p = prices?.[model];
  if (!p || !tokens) return null;
  const cached = Math.min(tokens.cached ?? 0, tokens.input ?? 0);
  const fresh = (tokens.input ?? 0) - cached;
  const usd = (fresh * (p.input ?? 0) + cached * (p.cached ?? p.input ?? 0) + (tokens.output ?? 0) * (p.output ?? 0)) / 1e6;
  return Math.round(usd * 10000) / 10000;
}

export const idOf = (rec, seat) => rec.keys?.[seat] ?? rec.names?.[seat] ?? `seat${seat}`;

// Stats per character over hand records (rows of other types are ignored); `tournaments`: [{ places: { id: place } }].
export function aggregate(records, { prices, tournaments = [], bluffEquity = BLUFF_EQUITY, equity } = {}) {
  const acc = new Map();
  for (const rec of records) {
    if (rec.type && rec.type !== 'hand') continue;
    const facts = analyzeHand(rec, { bluffEquity, ...(equity ? { equity } : {}) });
    for (const [s, f] of Object.entries(facts)) {
      const id = idOf(rec, s);
      let a = acc.get(id);
      if (!a) {
        a = { id, name: rec.names[s], model: rec.models?.[s] ?? null, hands: 0, net: 0, perHandBB: [], vpip: 0, pfr: 0, sawFlop: 0, bets: 0, raises: 0, calls: 0, facingBet: 0, foldsToBet: 0, showdowns: 0, showdownWins: 0, handsWon: 0, cbetOpp: 0, cbet: 0, lateAggression: 0, bluffs: 0, bluffHands: 0, bluffWon: 0, bluffCaught: 0, biggestPot: 0, allIns: 0, decisions: 0, fallbacks: 0, ms: [], tokens: { input: 0, output: 0, reasoning: 0, cached: 0 }, calls_: 0, failedCalls: 0 };
        acc.set(id, a);
      }
      a.name = rec.names[s];
      a.model = rec.models?.[s] ?? a.model;
      a.hands++;
      a.net += f.net;
      a.perHandBB.push(f.net / f.bb);
      for (const k of ['vpip', 'pfr', 'sawFlop', 'cbetOpp', 'cbet', 'bluffHand', 'bluffWon', 'bluffCaught', 'allIn']) if (f[k]) a[k === 'bluffHand' ? 'bluffHands' : k === 'allIn' ? 'allIns' : k]++;
      for (const k of ['bets', 'raises', 'calls', 'facingBet', 'foldsToBet', 'lateAggression', 'bluffs', 'decisions', 'fallbacks']) a[k] += f[k];
      if (f.showdown) {
        a.showdowns++;
        if (f.won) a.showdownWins++;
      }
      if (f.won) {
        a.handsWon++;
        a.biggestPot = Math.max(a.biggestPot, f.wonAmount);
      }
      a.ms.push(...f.decisionMs);
      if (f.usage) {
        for (const k of Object.keys(a.tokens)) a.tokens[k] += f.usage[k] ?? 0;
        a.calls_ += f.usage.calls ?? 0;
        a.failedCalls += f.usage.failed ?? 0;
      }
    }
  }
  const rows = [...acc.values()].map((a) => {
    const ci = meanCI(a.perHandBB);
    const places = tournaments.map((t) => t.places?.[a.id]).filter((x) => Number.isFinite(x));
    const totalTokens = a.tokens.input + a.tokens.output;
    return {
      id: a.id,
      name: a.name,
      model: a.model,
      hands: a.hands,
      net: a.net,
      bbWon: r1(a.perHandBB.reduce((x, y) => x + y, 0)),
      bb100: r1(ci.mean * 100),
      ci95: ci.lo == null ? null : [r1(ci.lo * 100), r1(ci.hi * 100)],
      handsWon: a.handsWon,
      showdowns: a.showdowns,
      showdownWinPct: pct(a.showdownWins, a.showdowns),
      vpip: pct(a.vpip, a.hands),
      pfr: pct(a.pfr, a.hands),
      af: a.calls ? r2((a.bets + a.raises) / a.calls) : a.bets + a.raises ? r2(a.bets + a.raises) : null,
      wtsd: pct(a.showdowns, a.sawFlop),
      sawFlop: a.sawFlop,
      cbetPct: pct(a.cbet, a.cbetOpp),
      cbetOpp: a.cbetOpp,
      foldToBetPct: pct(a.foldsToBet, a.facingBet),
      facingBet: a.facingBet,
      lateAggression: a.lateAggression,
      bluffs: a.bluffs,
      bluffRatePct: pct(a.bluffs, a.lateAggression),
      bluffHands: a.bluffHands,
      bluffSuccess: a.bluffWon,
      bluffSuccessPct: pct(a.bluffWon, a.bluffHands),
      caughtBluffing: a.bluffCaught,
      caughtPct: pct(a.bluffCaught, a.bluffHands),
      biggestPot: a.biggestPot,
      allIns: a.allIns,
      decisions: a.decisions,
      avgDecisionMs: a.ms.length ? Math.round(a.ms.reduce((x, y) => x + y, 0) / a.ms.length) : null,
      fallbacks: a.fallbacks,
      fallbackPct: pct(a.fallbacks, a.decisions),
      modelCalls: a.calls_,
      failedCalls: a.failedCalls,
      tokens: { ...a.tokens, total: totalTokens },
      tokensPerHand: a.hands ? Math.round(totalTokens / a.hands) : 0,
      costUSD: costOf(a.model, a.tokens, prices),
      ...(places.length ? { tournaments: places.length, avgPlace: r2(places.reduce((x, y) => x + y, 0) / places.length), wins: places.filter((p) => p === 1).length } : {}),
    };
  });
  rows.sort((x, y) => (y.bb100 ?? -Infinity) - (x.bb100 ?? -Infinity) || y.net - x.net);
  return rows;
}

// ---------------------------------------------------------------- personality highlights
const fmtMs = (ms) => (ms == null ? '—' : ms >= 10000 ? `${Math.round(ms / 1000)} 秒` : `${(ms / 1000).toFixed(1)} 秒`);
const fmtTokens = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n));

// One-liners derived from the stats. Rate-based tags need a minimum sample.
export function highlights(rows, { minHands = 10 } = {}) {
  const pool = rows.filter((r) => r.hands >= Math.min(minHands, Math.max(...rows.map((x) => x.hands), 0)));
  const out = [];
  const pick = (tag, emoji, list, val, better, text) => {
    const cands = list.filter((r) => val(r) != null && Number.isFinite(val(r)));
    if (cands.length < 1) return;
    // Nobody stands out when everyone has the same number.
    if (cands.length > 1 && cands.every((r) => val(r) === val(cands[0]))) return;
    const best = cands.reduce((a, b) => (better(val(b), val(a)) ? b : a));
    out.push({ tag, emoji, id: best.id, name: best.name, model: best.model, value: val(best), text: `${emoji} ${tag}：${best.name}（${text(best)}）` });
  };
  const hi = (a, b) => a > b;
  const lo = (a, b) => a < b;
  pick('最会赢', '🥇', pool, (r) => r.bb100, hi, (r) => `${r.bb100} bb/100，净赢 ${r.net} 筹码`);
  pick('最大输家', '🩸', pool, (r) => r.bb100, lo, (r) => `${r.bb100} bb/100，净输 ${-r.net} 筹码`);
  pick('诈唬之王', '🎭', pool.filter((r) => r.bluffs > 0), (r) => r.bluffs * 1000 + (r.bluffRatePct ?? 0), hi, (r) => `转牌/河牌诈唬 ${r.bluffs} 次，占后程下注的 ${r.bluffRatePct}%，成功 ${r.bluffSuccess} 次`);
  pick('最怂', '🐔', pool.filter((r) => r.facingBet >= 5), (r) => r.foldToBetPct, hi, (r) => `面对下注弃牌 ${r.foldToBetPct}%`);
  pick('跟注站', '📞', pool.filter((r) => r.sawFlop >= 5), (r) => r.wtsd, hi, (r) => `看到翻牌后摊牌率 ${r.wtsd}%，面对下注只弃 ${r.foldToBetPct ?? '—'}%`);
  pick('最松', '🌊', pool, (r) => r.vpip, hi, (r) => `入池率 VPIP ${r.vpip}%`);
  pick('最紧', '🪨', pool, (r) => r.vpip, lo, (r) => `入池率 VPIP ${r.vpip}%`);
  pick('最凶', '🔥', pool, (r) => r.af, hi, (r) => `激进度 AF ${r.af}，翻牌前加注率 ${r.pfr}%`);
  pick('最常被抓包', '🚨', pool.filter((r) => r.caughtBluffing > 0), (r) => r.caughtBluffing, hi, (r) => `诈唬到摊牌被抓 ${r.caughtBluffing} 次`);
  pick('全下狂魔', '💥', pool.filter((r) => r.allIns > 0), (r) => r.allIns, hi, (r) => `全下 ${r.allIns} 次`);
  pick('最大底池', '🏦', pool.filter((r) => r.biggestPot > 0), (r) => r.biggestPot, hi, (r) => `一手赢下 ${r.biggestPot} 筹码`);
  if (pool.some((r) => r.costUSD != null)) pick('最贵', '💰', pool, (r) => r.costUSD, hi, (r) => `约 $${r.costUSD}，${fmtTokens(r.tokens.total)} token`);
  else pick('最费 token', '💰', pool.filter((r) => r.tokens.total > 0), (r) => r.tokens.total, hi, (r) => `${fmtTokens(r.tokens.total)} token，每手 ${fmtTokens(r.tokensPerHand)}`);
  pick('最快', '⚡', pool, (r) => r.avgDecisionMs, lo, (r) => `平均每次决策 ${fmtMs(r.avgDecisionMs)}`);
  pick('最慢', '🐢', pool, (r) => r.avgDecisionMs, hi, (r) => `平均每次决策 ${fmtMs(r.avgDecisionMs)}`);
  pick('最不稳定', '🧯', pool.filter((r) => r.fallbacks > 0), (r) => r.fallbacks, hi, (r) => `${r.fallbacks} 次决策调用失败，由程序代打`);
  return out;
}

// ---------------------------------------------------------------- summary + markdown
// A hand played during an endpoint outage (a large share of its decisions fell back to the program) says little
// about the models: the summary leaves it out (the runner already refuses to record the worst ones).
export function outageHand(rec, share = 0.3) {
  const acts = (rec.log ?? []).filter((e) => ACTIONS.has(e.action));
  const fb = acts.filter((e) => e.fallback).length;
  return acts.length >= 4 && fb >= 3 && fb / acts.length >= share;
}

export function buildSummary(records, meta = {}, { prices, tournaments, outageShare = 0.3 } = {}) {
  const all = records.filter((r) => !r.type || r.type === 'hand');
  const hands = outageShare ? all.filter((h) => !outageHand(h, outageShare)) : all;
  const tours = tournaments ?? records.filter((r) => r.type === 'tournament');
  const players = aggregate(hands, { prices, tournaments: tours });
  const totals = {
    hands: hands.length,
    excludedHands: all.length - hands.length,
    tokens: players.reduce((a, p) => a + p.tokens.total, 0),
    costUSD: players.some((p) => p.costUSD != null) ? Math.round(players.reduce((a, p) => a + (p.costUSD ?? 0), 0) * 10000) / 10000 : null,
    fallbacks: players.reduce((a, p) => a + p.fallbacks, 0),
    decisions: players.reduce((a, p) => a + p.decisions, 0),
    wallMs: all.reduce((a, h) => a + (h.ms ?? 0), 0),
    tournaments: tours.length,
  };
  return { meta: { ...meta, generatedAt: new Date().toISOString() }, totals, players, highlights: highlights(players), tournaments: tours.map((t) => ({ idx: t.idx, hands: t.hands, places: t.places })) };
}

// YYYY-MM-DD in the local time zone of whoever builds the report.
const localDate = (iso) => (iso ? new Date(iso).toLocaleDateString('sv-SE') : '');
const cell = (x, suffix = '') => (x == null ? '—' : `${x}${suffix}`);

export function leaderboardMarkdown(summary) {
  const { meta = {}, totals = {}, players = [], highlights: hl = [] } = summary;
  const n = players.length;
  const hands = totals.hands ?? 0;
  const tour = players.some((p) => p.tournaments);
  const lines = [
    `# 🏆 LLM 德扑擂台 / LLM Poker Arena`,
    '',
    `**LLM Poker Arena — ${n} models, ${hands} hands of No-Limit Hold'em (${meta.mode ?? 'cash'}, style ${meta.style ?? 'off'}, tools ${meta.tools ?? 'off'})**`,
    '',
    `## 我让 ${n} 个大模型打了 ${hands} 手德扑：谁最会诈唬、谁最怂、谁最贵`,
    '',
    '| # | 角色 | 模型 | 手数 | 净赢筹码 | bb/100 | 95% 区间 | 摊牌胜率 | VPIP | PFR | AF | WTSD | C-bet | 面对下注弃牌 | 诈唬次数 (占后程下注) | 诈唬成功 | 被抓 | 最大底池 | 全下 | 平均思考 | Token | 费用 | 回退 |' + (tour ? ' 平均名次 | 冠军 |' : ''),
    '|---|---|---|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|' + (tour ? '---:|---:|' : ''),
    ...players.map(
      (p, i) =>
        `| ${i + 1} | ${p.name} | \`${p.model ?? '—'}\` | ${p.hands} | ${p.net > 0 ? '+' : ''}${p.net} | **${cell(p.bb100)}** | ${p.ci95 ? `${p.ci95[0]} ~ ${p.ci95[1]}` : '—'} | ${cell(p.showdownWinPct, '%')} (${p.showdowns}) | ${cell(p.vpip, '%')} | ${cell(p.pfr, '%')} | ${cell(p.af)} | ${cell(p.wtsd, '%')} | ${cell(p.cbetPct, '%')} | ${cell(p.foldToBetPct, '%')} | ${p.bluffs} (${cell(p.bluffRatePct, '%')}) | ${p.bluffSuccess}/${p.bluffHands} | ${p.caughtBluffing} | ${p.biggestPot} | ${p.allIns} | ${p.avgDecisionMs == null ? '—' : `${(p.avgDecisionMs / 1000).toFixed(1)}s`} | ${fmtTokens(p.tokens.total)} | ${p.costUSD == null ? '—' : `$${p.costUSD}`} | ${p.fallbacks} |` +
        (tour ? ` ${cell(p.avgPlace)} | ${p.wins ?? 0} |` : ''),
    ),
    '',
    '### 性格速写 / Highlights',
    '',
    ...hl.map((h) => `- ${h.text}`),
    '',
    '### 对局设置 / Run settings',
    '',
    `- 日期：${localDate(meta.startedAt ?? summary.meta?.generatedAt)}（生成于 ${summary.meta?.generatedAt ?? ''}）`,
    `- 运行 ID：\`${meta.runId ?? '—'}\``,
    `- 模式：${meta.mode === 'tournament' ? '锦标赛（淘汰到只剩一人，重复多场）' : `现金桌${meta.reset === false ? '（筹码延续，输光自动补码）' : '（每手开始时所有人筹码重置为起始筹码）'}`}；盲注 ${meta.blinds ?? '—'}，起始筹码 ${meta.startingStack ?? '—'}`,
    `- 手数：${hands}${totals.tournaments ? `，锦标赛 ${totals.tournaments} 场` : ''}${totals.excludedHands ? `（另有 ${totals.excludedHands} 手因模型接口故障、大量决策由程序代打而不计入）` : ''}`,
    `- 模型：${players.map((p) => `${p.name} (\`${p.model}\`)`).join('、')}`,
    `- 牌风教练（style）：${meta.style === 'on' ? '开（每个角色按自己的牌风参数和建议打）' : '关（不给牌风、不给建议，比的是模型本身）'}；工具调用（tools）：${meta.tools === 'on' ? '开' : '关（全部信息写在提示词里）'}`,
    `- 总 token：${fmtTokens(totals.tokens ?? 0)}${totals.costUSD != null ? `，估算费用 $${totals.costUSD}` : ''}；决策 ${totals.decisions ?? 0} 次，其中回退（调用失败由程序代打）${totals.fallbacks ?? 0} 次；用时 ${Math.round((totals.wallMs ?? 0) / 60000)} 分钟`,
    '',
    '### 指标说明 / Metrics',
    '',
    '- **bb/100**：每 100 手赢多少个大盲，95% 区间按每手结果的标准误估算（区间跨过 0 说明还分不出胜负，样本越大越准）。',
    '- **VPIP / PFR**：翻牌前主动入池 / 加注的手数比例；**AF**：翻牌后（下注+加注）/ 跟注；**WTSD**：看到翻牌后打到摊牌的比例；**C-bet**：翻牌前最后加注者在翻牌圈有机会时继续下注的比例。',
    `- **诈唬**：转牌或河牌下注/加注时，手牌对一手随机牌的胜率低于 ${Math.round(BLUFF_EQUITY * 100)}%；**诈唬成功**：这一手所有人弃牌、诈唬者拿下底池；**被抓**：诈唬后打到摊牌并且输了。`,
    '- **回退**：模型调用失败或超时，由程序按胜率代打的决策次数（计入该模型的成绩）。',
    '',
  ];
  return lines.join('\n');
}
