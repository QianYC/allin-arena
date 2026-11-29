// LLM poker arena: AI-only headless games with the real Game / AI code, every hand saved to JSONL, then a
// leaderboard (arena/results/<run>.json, arena/LEADERBOARD.md, public/arena/latest.json).
//
//   node tools/arena.mjs [--hands 100] [--mode cash|tournament] [--seats opus,sonnet,...] [--config path]
//                        [--tools off|on] [--style off|on] [--persona on|off] [--reset on|off] [--stack N]
//                        [--out arena/results] [--run id] [--resume [id]] [--prices arena/prices.json]
//                        [--talk 30] [--no-publish]
//   node tools/arena.mjs report [id|file.jsonl] [--prices ...] [--no-publish]   (rebuild the outputs from a run file)
//
// The host seat (seat 0) never plays: it sits out with no chips and the game runs in spectator mode, so it neither
// waits for a human nor ends with a defeat screen. Ctrl+C is safe: finished hands are already on disk; continue with
// --resume.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Game, scanArt } from '../src/game.js';
import { buildSummary, leaderboardMarkdown, outageHand } from '../src/arena-stats.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- CLI
export function parseArgs(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) {
      o._.push(a);
      continue;
    }
    const [k, inline] = a.slice(2).split('=', 2);
    if (k.startsWith('no-')) o[k.slice(3)] = false;
    else if (inline !== undefined) o[k] = inline;
    else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) o[k] = argv[++i];
    else o[k] = true;
  }
  return o;
}
const onOff = (v, dflt) => (v === undefined ? dflt : v === true || v === 'on' || v === 'true' || v === '1' ? 'on' : 'off');

const args = parseArgs(process.argv.slice(2));
const OUT = path.resolve(ROOT, args.out ?? 'arena/results');
const pricesFile = args.prices ? path.resolve(args.prices) : path.join(ROOT, 'arena', 'prices.json');
const prices = fs.existsSync(pricesFile) ? JSON.parse(fs.readFileSync(pricesFile, 'utf8')) : null;
const publish = args.publish !== false;

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {} // a line cut off by a crash
  }
  return out;
}

function latestRunId() {
  if (!fs.existsSync(OUT)) return null;
  const files = fs.readdirSync(OUT).filter((f) => f.endsWith('.jsonl')).map((f) => ({ f, t: fs.statSync(path.join(OUT, f)).mtimeMs }));
  files.sort((a, b) => b.t - a.t);
  return files[0]?.f.replace(/\.jsonl$/, '') ?? null;
}

// Writes <run>.json and, unless --no-publish, arena/LEADERBOARD.md and public/arena/latest.json.
function writeOutputs(runId, rows, { final = false } = {}) {
  const meta = rows.find((r) => r.type === 'meta') ?? { runId };
  const { type, ...m } = meta;
  const summary = buildSummary(rows.filter((r) => r.type !== 'meta'), { ...m, runId, complete: final || undefined, pricesFile: prices ? path.relative(ROOT, pricesFile) : undefined }, { prices });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `${runId}.json`), `${JSON.stringify(summary, null, 2)}\n`);
  if (publish && final) {
    fs.mkdirSync(path.join(ROOT, 'public', 'arena'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'arena', 'LEADERBOARD.md'), leaderboardMarkdown(summary));
    fs.writeFileSync(path.join(ROOT, 'public', 'arena', 'latest.json'), `${JSON.stringify(summary, null, 2)}\n`);
  }
  return summary;
}

if (args._[0] === 'report') {
  let id = args._[1] ?? latestRunId();
  if (!id) throw new Error('no run file found');
  const file = id.endsWith('.jsonl') ? path.resolve(id) : path.join(OUT, `${id}.jsonl`);
  id = path.basename(file, '.jsonl');
  const summary = writeOutputs(id, readJsonl(file), { final: true });
  console.log(leaderboardMarkdown(summary));
  process.exit(0);
}

// ---------------------------------------------------------------- run setup

let runId = typeof args.resume === 'string' ? args.resume : args.resume ? latestRunId() : args.run;
if (args.resume && !runId) throw new Error('--resume: no run file found');
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13);
runId ??= `${stamp}-${args.mode ?? 'cash'}`;
const runFile = path.join(OUT, `${runId}.jsonl`);
const previous = readJsonl(runFile);
if (previous.length && !args.resume) throw new Error(`${path.relative(ROOT, runFile)} already exists: pass --resume to continue it or --run <new id>`);
const oldMeta = previous.find((r) => r.type === 'meta');
const configPath = args.config ? path.resolve(args.config) : oldMeta?.configPath ? path.resolve(ROOT, oldMeta.configPath) : path.resolve([path.join(ROOT, 'config.json'), path.join(ROOT, 'config.example.json')].find((p) => fs.existsSync(p)));
const userCfg = JSON.parse(fs.readFileSync(configPath, 'utf8')); // read only, never written

// Settings: a resumed run keeps its own (only --hands may grow).
const settings = oldMeta
  ? { ...oldMeta, hands: Number(args.hands ?? oldMeta.hands) }
  : {
      type: 'meta',
      runId,
      startedAt: new Date().toISOString(),
      mode: args.mode === 'tournament' ? 'tournament' : 'cash',
      hands: Number(args.hands ?? 100),
      seats: args.seats ? String(args.seats).split(',').map((s) => s.trim()).filter(Boolean) : userCfg.ai.map((a) => a.key),
      tools: onOff(args.tools, 'off'),
      style: onOff(args.style, 'off'),
      persona: onOff(args.persona, 'on'),
      reset: onOff(args.reset, 'on') === 'on',
      talkMemory: Number(args.talk ?? 30),
    };
const missing = settings.seats.filter((k) => !userCfg.ai.some((a) => a.key === k));
if (missing.length) throw new Error(`unknown characters: ${missing.join(', ')} (config has ${userCfg.ai.map((a) => a.key).join(', ')})`);
if (settings.seats.length < 2) throw new Error('need at least 2 characters');

const cfg = structuredClone(userCfg);
delete cfg.slack;
cfg.ai = settings.seats.map((k) => {
  const a = structuredClone(userCfg.ai.find((x) => x.key === k));
  if (settings.style !== 'on') delete a.style; // raw model: no style parameters, no coach advice, no tilt
  if (settings.persona !== 'on') delete a.persona;
  return a;
});
const tour = settings.mode === 'tournament';
const bb = Number(cfg.bigBlind ?? 20);
const startingStack = Number(args.stack ?? settings.startingStack ?? (tour ? cfg.startingStack : bb * 100));
Object.assign(cfg, {
  startingStack,
  minActionDelayMs: 0,
  autoNextHandMs: 0,
  spectateDelayMs: 0,
  quickReplies: false,
  sideline: { enabled: false },
  aiTools: settings.tools === 'on',
  talkMemory: settings.talkMemory,
  eliminateBusted: tour,
  aiAutoRebuy: true,
  handsPerLevel: tour ? (cfg.handsPerLevel ?? 0) : 0,
  randomSeats: true,
});
settings.startingStack = startingStack;
settings.blinds = `${cfg.smallBlind}/${cfg.bigBlind}${tour && cfg.handsPerLevel ? `（每 ${cfg.handsPerLevel} 手升盲）` : ''}`;
settings.models = Object.fromEntries(cfg.ai.map((a) => [a.key, a.model]));
settings.configPath = path.relative(ROOT, configPath); // relative: run files get published, local paths should not
// For the web page: how each character looks (portraits are web paths under public/).
settings.chars = Object.fromEntries(
  cfg.ai.map((a) => {
    let portrait;
    try {
      portrait = scanArt(path.join(ROOT, 'public'), a).portrait?.replace(/\?v=\d+$/, '');
    } catch {}
    return [a.key, { name: a.name, model: a.model, title: a.title, avatar: a.avatar, color: a.color, portrait, faceFocus: a.faceFocus, style: userCfg.ai.find((x) => x.key === a.key)?.style?.preset }];
  }),
);

// The AI-only game: no end-screen lines, quick replies or sideline chatter (they cost tokens and change nothing).
class ArenaGame extends Game {
  async fetchTaunt() {
    return { say: '' };
  }
  async fetchKnockoutLine() {
    return { line: '' };
  }
  makeQuickReplies() {}
  sidelineTrigger() {}
  sidelineAfterHand() {}
}

const tmpRoot = path.join(os.tmpdir(), 'holdem-arena', runId);
let errorsThisHand = [];
const gameLog = (line) => {
  const s = String(line);
  if (/\[ai\]|could not decide|hand crashed/.test(s)) errorsThisHand.push(s.slice(0, 200));
  if (/hand crashed/.test(s)) console.error(s);
};

function makeGame(idx) {
  const dataDir = path.join(tmpRoot, `game-${idx}`);
  fs.mkdirSync(dataDir, { recursive: true });
  const g = new ArenaGame(cfg, { log: gameLog, dataDir, publicDir: path.join(ROOT, 'public') });
  // The host does not play: no chips, sitting out, the table runs in spectator mode (no human turns, no defeat).
  const host = g.table.players[0];
  host.stack = 0;
  host.sittingOut = true;
  g.spectating = true;
  g.spectatePaused = false;
  g.on('humanTurn', ({ legal, turnId, player }) => setImmediate(() => g.act(legal.canCheck ? 'check' : 'fold', 0, 'arena', turnId, player.seat)));
  return g;
}

const usageOf = (g) => Object.fromEntries(Object.entries(g.stats).map(([id, s]) => [id, { ...s.tokens, calls: s.calls, failed: s.failedCalls }]));
function usageDiff(g, before) {
  const now = usageOf(g);
  const out = {};
  for (const p of g.table.players) {
    if (p.kind !== 'ai') continue;
    const a = now[p.id] ?? {};
    const b = before[p.id] ?? {};
    const d = Object.fromEntries(['input', 'output', 'reasoning', 'cached', 'calls', 'failed'].map((k) => [k, (a[k] ?? 0) - (b[k] ?? 0)]));
    if (d.calls) out[p.seat] = d;
  }
  return out;
}

function handRecord(g, rec, n, ms, usage) {
  const keys = Object.fromEntries(Object.keys(rec.names).map((s) => [s, g.table.players[s].key]));
  const { pots, reveals, net, won, showdown, refund } = rec.result;
  return {
    type: 'hand',
    run: runId,
    n,
    tour: tour ? tourIdx : undefined,
    game: rec.game,
    hand: rec.hand,
    at: new Date().toISOString(),
    sb: g.table.smallBlind,
    bb: g.table.bigBlind,
    names: rec.names,
    keys,
    models: rec.models,
    button: rec.button,
    start: rec.start,
    end: rec.end,
    holesBySeat: rec.holesBySeat,
    board: rec.board,
    log: rec.log.map(({ at, idx, ...e }) => e),
    result: { pots, reveals, net, won, showdown, refund },
    usage,
    errors: errorsThisHand.length ? [...new Set(errorsThisHand)].slice(0, 6) : undefined,
    ms,
  };
}

// ---------------------------------------------------------------- main loop
fs.mkdirSync(OUT, { recursive: true });
const rows = previous.length ? previous : [settings];
if (!previous.length) fs.appendFileSync(runFile, `${JSON.stringify(settings)}\n`);
else if (settings.hands !== oldMeta.hands) console.log(`[arena] target raised to ${settings.hands} hands`);
const append = (row) => {
  rows.push(row);
  fs.appendFileSync(runFile, `${JSON.stringify(row)}\n`);
};
// Hands from an endpoint outage (older runs may hold some) are left out of the summary, so they do not count.
const cleanHands = (list) => list.filter((r) => r.type === 'hand' && !outageHand(r)).length;
let handsDone = cleanHands(rows);
const doneAtStart = handsDone;
let tourIdx = rows.filter((r) => r.type === 'tournament').length + 1;
const maxBadHands = Number(args['max-bad'] ?? 4);
const pauseMs = Number(args['pause-ms'] ?? 120000);
const t0 = Date.now();
let badStreak = 0;
let stopping = false;

process.on('SIGINT', () => {
  if (stopping) process.exit(130);
  stopping = true;
  console.log('\n[arena] stopping after this hand (Ctrl+C again to quit now; finished hands are saved)');
});

console.log(`[arena] run ${runId}: ${settings.mode}, ${settings.seats.length} characters (${settings.seats.join(', ')}), style ${settings.style}, tools ${settings.tools}, ${handsDone}/${settings.hands} hands done`);
console.log(`[arena] hands -> ${path.relative(ROOT, runFile)}; game data in ${tmpRoot}`);

let g = makeGame(tour ? tourIdx : 1);
let tourHands = tour ? rows.filter((r) => r.type === 'hand' && r.tour === tourIdx).length : 0;
const tourCap = Number(args['tour-cap'] ?? 600);

while (!stopping && (handsDone < settings.hands || (tour && tourHands > 0))) {
  if (tour && (g.status === 'gameOver' || g.table.live().length < 2 || tourHands >= tourCap)) {
    const places = Object.fromEntries(g.table.players.filter((p) => p.kind === 'ai').map((p) => [p.key, p.place ?? (p.stack > 0 ? 1 : null)]));
    // Hitting the safety cap: whoever has chips shares the finish by stack size.
    if (tourHands >= tourCap) g.table.players.filter((p) => p.kind === 'ai' && !p.place && p.stack > 0).sort((a, b) => b.stack - a.stack).forEach((p, i) => (places[p.key] = i + 1));
    append({ type: 'tournament', idx: tourIdx, hands: tourHands, places, at: new Date().toISOString() });
    const champ = Object.entries(places).find(([, v]) => v === 1)?.[0];
    console.log(`[arena] tournament ${tourIdx} over after ${tourHands} hands: champion ${champ}`);
    tourIdx++;
    tourHands = 0;
    if (handsDone >= settings.hands) break;
    g = makeGame(tourIdx);
    continue;
  }
  if (!tour && settings.reset) for (const p of g.table.players) if (p.kind === 'ai') p.stack = startingStack;
  errorsThisHand = [];
  const before = usageOf(g);
  const startNo = g.table.handNo;
  const h0 = Date.now();
  const r = g.nextHand('arena');
  if (!r.ok) {
    console.error(`[arena] cannot deal: ${r.error}`);
    break;
  }
  await g.running;
  const rec = g.handHistory.at(-1);
  const ms = Date.now() - h0;
  if (!rec || rec.hand !== startNo + 1 || rec.game !== g.gameId) {
    console.error(`[arena] hand ${startNo + 1} did not finish (void): ${errorsThisHand.at(-1) ?? ''}`);
    continue;
  }
  const usage = usageDiff(g, before);
  const acts = rec.log.filter((e) => ['fold', 'check', 'call', 'bet', 'raise'].includes(e.action));
  const fb = acts.filter((e) => e.fallback).length;
  // The endpoint is failing for most decisions: do not record garbage, back off and try again.
  if (outageHand(rec)) {
    badStreak++;
    console.error(`[arena] hand ${rec.hand}: ${fb}/${acts.length} decisions fell back (${errorsThisHand.at(-1) ?? 'no detail'}); not recorded (${badStreak}/${maxBadHands})`);
    if (badStreak >= maxBadHands) {
      console.error(`[arena] the model endpoint looks down; stopping. Continue later with: node tools/arena.mjs --resume ${runId}`);
      writeOutputs(runId, rows);
      process.exit(2);
    }
    await sleep(pauseMs * badStreak);
    continue;
  }
  badStreak = 0;
  handsDone++;
  if (tour) tourHands++;
  const row = handRecord(g, rec, handsDone, ms, usage);
  append(row);
  const pot = rec.result.pots.reduce((a, p) => a + p.amount, 0);
  const win = [...new Set(rec.result.pots.flatMap((p) => p.winners))].map((s) => g.table.players[s].name).join('/');
  const tok = Object.values(usage).reduce((a, u) => a + u.input + u.output, 0);
  const eta = Math.round((((Date.now() - t0) / Math.max(1, handsDone - doneAtStart)) * (settings.hands - handsDone)) / 60000);
  console.log(`[arena] ${String(handsDone).padStart(4)}/${settings.hands}${tour ? ` T${tourIdx}#${tourHands}` : ''} pot ${String(pot).padStart(5)} → ${win}${rec.result.showdown ? ' (摊牌)' : ''} | ${acts.length} decisions${fb ? `, ${fb} fallback` : ''} | ${(ms / 1000).toFixed(0)}s, ${(tok / 1000).toFixed(1)}k tok | ETA ${eta} min`);
  if (handsDone % 10 === 0) writeOutputs(runId, rows);
}

const done = handsDone >= settings.hands && !(tour && tourHands > 0);
const summary = writeOutputs(runId, rows, { final: done });
console.log(`[arena] ${done ? 'done' : 'paused'}: ${handsDone} hands, ${summary.totals.tokens} tokens, ${summary.totals.fallbacks} fallbacks, ${Math.round((Date.now() - t0) / 60000)} min this session`);
console.log(`[arena] summary: ${path.relative(ROOT, path.join(OUT, `${runId}.json`))}${done && publish ? ' + arena/LEADERBOARD.md + public/arena/latest.json' : ''}`);
if (!done) console.log(`[arena] continue with: node tools/arena.mjs --resume ${runId}`);
process.exit(0);
