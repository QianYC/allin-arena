// Onboarding: the openai-chat route (plain call + tool loop, against a local mock server), demo mode (no network),
// provider-routed quick replies, model auto-assignment and the setup wizard's save validation (unit + HTTP).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { aiDecide, askModel, isDemo, listModels, onUsage, quickReplies, routeOf } from '../src/ai.js';
import { CANNED, demoAnswer, demoDecision, GENERIC, linesFor } from '../src/canned.js';
import { Game } from '../src/game.js';
import { applySetup, assignModels, buildRoute, pickQuick } from '../src/onboarding.js';
import { coachAdvice } from '../src/style.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// A mock HTTP server: `handler(req, body)` returns { status?, json }; every request is recorded.
async function mock(handler) {
  const requests = [];
  const server = http.createServer((req, res) => {
    let text = '';
    req.on('data', (c) => (text += c));
    req.on('end', async () => {
      const body = text ? JSON.parse(text) : null;
      requests.push({ method: req.method, url: req.url, headers: req.headers, body });
      const r = (await handler(req, body, requests.length)) ?? { json: {} };
      res.writeHead(r.status ?? 200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(r.json));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { requests, url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => (server.closeAllConnections(), server.close(r))) };
}

const legal = { canCheck: true, canCall: false, canRaise: true, isBet: true, toCall: 0, pot: 30, stack: 200, currentBet: 0, minTo: 20, maxTo: 200 };
const view = () => ({
  handNo: 1,
  street: 'preflop',
  board: [],
  bigBlind: 20,
  smallBlind: 10,
  sbSeat: 0,
  bbSeat: 1,
  button: 0,
  pot: 30,
  log: [],
  players: [
    { seat: 0, name: 'Opus', hole: ['As', 'Ad'], inHand: true, folded: false, stack: 200, bet: 0, total: 0 },
    { seat: 1, name: 'Bob', hole: [null, null], inHand: true, folded: false, stack: 200, bet: 0, total: 0 },
  ],
});
const chatReply = (content, extra = {}) => ({ json: { choices: [{ message: { role: 'assistant', content, ...extra } }], usage: { prompt_tokens: 100, completion_tokens: 20, prompt_tokens_details: { cached_tokens: 40 }, completion_tokens_details: { reasoning_tokens: 5 } } } });

test('openai-chat: plain call (system + user, Bearer key, json mode where enabled) with usage reporting', async () => {
  const m = await mock(() => chatReply('好的 {"say": "你好", "emote": null}'));
  const reports = [];
  onUsage((e) => reports.push(e));
  try {
    const cfg = { providers: { local: { type: 'openai-chat', baseUrl: `${m.url}/v1`, apiKey: 'sk-test', jsonMode: true } } };
    const player = { name: 'T', model: 'm1', provider: 'local', seat: 0 };
    const d = await askModel(cfg, player, '说句话，只输出 JSON', 2);
    assert.equal(d.say, '你好');
    const r = m.requests[0];
    assert.equal(r.url, '/v1/chat/completions');
    assert.equal(r.headers.authorization, 'Bearer sk-test');
    assert.deepEqual(r.body.messages.map((x) => x.role), ['system', 'user']);
    assert.deepEqual(r.body.response_format, { type: 'json_object' });
    assert.equal(r.body.max_tokens, 1500);
    assert.equal(r.body.stream, false);
    assert.deepEqual(reports[0].usage, { input: 100, output: 20, reasoning: 5, cached: 40 });
  } finally {
    onUsage(null);
    await m.close();
  }
});

test('openai-chat: tool loop (tool_calls → role "tool" with tool_call_id), also as the default route via llm.type', async () => {
  const m = await mock((req, body, n) =>
    n === 1 ? chatReply(null, { tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'get_latest_round', arguments: '{}' } }] }) : chatReply('{"action": "raise", "amount": 60, "say": "加注"}'),
  );
  try {
    const cfg = { type: 'openai-chat', baseUrl: `${m.url}/v1`, apiKey: 'k' };
    assert.equal(routeOf(cfg, null).type, 'openai-chat');
    const player = { id: 'ai1', name: 'T', model: 'm1', seat: 0 };
    const d = await aiDecide(cfg, player, legal, view(), [], () => {}, [], { get_latest_round: () => ({ me: 'AA' }) });
    assert.equal(d.fallback, undefined, d.error);
    assert.equal(d.action, 'raise');
    assert.deepEqual(d.tools, ['get_latest_round']);
    const [first, second] = m.requests;
    assert.equal(first.body.tools[0].type, 'function');
    assert.equal(first.body.tools[0].function.name, 'get_latest_round');
    assert.equal(first.body.tool_choice, 'auto');
    assert.equal(first.body.response_format, undefined); // never together with tools
    const msgs = second.body.messages;
    assert.equal(msgs.at(-2).role, 'assistant');
    assert.equal(msgs.at(-2).tool_calls[0].id, 'call_1');
    assert.deepEqual(msgs.at(-1), { role: 'tool', tool_call_id: 'call_1', content: JSON.stringify({ me: 'AA' }) });
  } finally {
    await m.close();
  }
});

test('openai-chat: a model without tool support falls back to the all-in-the-prompt request', async () => {
  const m = await mock((req, body) => (body.tools ? { status: 400, json: { error: { message: 'model does not support tools' } } } : chatReply('{"action": "check"}')));
  try {
    const cfg = { providers: { ollama: { type: 'openai-chat', baseUrl: `${m.url}/v1` } } };
    const d = await aiDecide(cfg, { id: 'ai1', name: 'T', model: 'tiny', provider: 'ollama', seat: 0 }, legal, view(), [], () => {}, [], { get_latest_round: () => ({}) });
    assert.equal(d.fallback, undefined, d.error);
    assert.equal(d.action, 'check');
    assert.equal(m.requests.length, 2);
    assert.equal(m.requests[1].body.tools, undefined);
    // A provider on this machine without a key is sent no Authorization header.
    assert.equal(m.requests[0].headers.authorization, undefined);
  } finally {
    await m.close();
  }
});

test('openai-chat: listModels reads {baseUrl}/models', async () => {
  const m = await mock(() => ({ json: { object: 'list', data: [{ id: 'qwen2.5:7b' }, { id: 'llama3.1:8b' }, { id: 'qwen2.5:7b' }] } }));
  try {
    const cfg = { providers: { ollama: { type: 'openai-chat', baseUrl: `${m.url}/v1` } } };
    assert.deepEqual(await listModels(cfg, routeOf(cfg, { provider: 'ollama' })), ['llama3.1:8b', 'qwen2.5:7b']);
    assert.equal(m.requests[0].url, '/v1/models');
  } finally {
    await m.close();
  }
});

test('quick replies use quickReplyProvider routes (chat; anthropic with thinking off) and canned lines in demo mode', async () => {
  const answer = '{"bluff": "我牌很烂", "truth": "还行", "taunt": "来啊", "meek": "放过我", "flirt": "看我"}';
  const m = await mock((req) => (req.url.endsWith('/v1/messages') ? { json: { content: [{ type: 'text', text: answer }], usage: { input_tokens: 5, output_tokens: 5 } } } : chatReply(answer)));
  try {
    const cfg = { providers: { fast: { type: 'openai-chat', baseUrl: `${m.url}/v1`, apiKey: 'k' }, claude: { type: 'anthropic-messages', baseUrl: m.url, apiKey: 'k2' } } };
    const human = { seat: 1 };
    const v = view();
    v.players[1].hole = ['Kh', 'Kd'];
    v.players[0].hole = [null, null];
    const a = await quickReplies(cfg, { model: 'small', provider: 'fast' }, human, legal, v);
    assert.equal(a.length, 5);
    assert.equal(m.requests[0].url, '/v1/chat/completions');
    const b = await quickReplies(cfg, { model: 'haiku', provider: 'claude' }, human, legal, v);
    assert.equal(b.find((x) => x.style === 'taunt').text, '来啊');
    assert.equal(m.requests[1].url, '/v1/messages');
    assert.equal(m.requests[1].headers['x-api-key'], 'k2');
    assert.deepEqual(m.requests[1].body.thinking, { type: 'disabled' });
    const demo = await quickReplies({ mode: 'demo' }, { model: 'x' }, human, legal, v);
    assert.ok(demo.length >= 4);
    assert.equal(m.requests.length, 2);
  } finally {
    await m.close();
  }
});

test('demo mode: decisions follow the style coach, lines are canned, nothing touches the network', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = () => {
    throw new Error('network used in demo mode');
  };
  try {
    const cfg = { mode: 'demo', baseUrl: 'http://127.0.0.1:9/v1' };
    const player = { id: 'ai1', key: 'grok', name: 'Grok', model: 'grok-4.7', seat: 0, style: { preset: 'maniac' }, stickers: [{ id: 'smug' }, { id: 'shock' }] };
    assert.ok(isDemo(cfg, player));
    assert.ok(isDemo({}, { model: 'demo' }));
    for (let i = 0; i < 30; i++) {
      const coach = coachAdvice(player, legal, view(), { r: i / 30 });
      const d = await aiDecide(cfg, player, legal, view(), [], () => {}, [], { get_latest_round: () => ({}) }, coach);
      assert.equal(d.action, coach.advice.action);
      assert.ok(!d.fallback);
      if (d.say) assert.ok(CANNED.grok[{ raise: 'raise', allin: 'allin', check: 'check', call: 'call', fold: 'fold' }[d.action]].includes(d.say) || CANNED.grok.bigWin.includes(d.say) || CANNED.grok.badBeat.includes(d.say), d.say);
      if (d.emote) assert.ok(['smug', 'shock'].includes(d.emote));
    }
    // Talk about half the time, not always (seeded, so the count does not depend on luck).
    let seed = 12345;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    let said = 0;
    for (let i = 0; i < 200; i++) if (demoDecision(player, legal, view(), { coach: coachAdvice(player, legal, view(), { r: rand() }), rand }).say) said++;
    assert.ok(said > 40 && said < 180, `said ${said}/200`);
    // Helper lines (sideline / knock-out / end screens) answer from the canned set.
    const s = await askModel(cfg, { ...player, purpose: 'sideline' }, 'prompt', 2, { demo: { kind: 'sideline', why: '有人点名', mustAnswer: true } });
    assert.ok(CANNED.grok.named.includes(s.say));
    const ko = demoAnswer(player, { kind: 'ko', winner: 'Opus' }, () => 0);
    assert.equal(ko.say, CANNED.grok.ko[0].replace('{winner}', 'Opus'));
    for (const kind of ['koHuman', 'defeat', 'victory', 'champion']) assert.ok(demoAnswer(player, { kind }).say);
    assert.ok(demoAnswer(player, { kind: 'defeat' }).penalty);
    assert.ok(demoAnswer(player, { kind: 'koHuman' }).reward);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('canned lines: every default character has every situation; unknown characters get the generic set', () => {
  const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'characters.json'), 'utf8')).characters;
  const situations = Object.keys(GENERIC);
  for (const c of lib) {
    assert.ok(CANNED[c.key], `no lines for ${c.key}`);
    for (const s of situations) assert.ok(CANNED[c.key][s]?.length >= 3, `${c.key}.${s}`);
  }
  assert.deepEqual(linesFor('somebody-new', 'fold'), GENERIC.fold);
});

test('demo mode: a whole game plays without model calls (quick replies, knock-outs and end screens included)', { timeout: 60000 }, async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = () => {
    throw new Error('network used in demo mode');
  };
  try {
    const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'characters.json'), 'utf8')).characters;
    const logs = [];
    const game = new Game({ startingStack: 200, smallBlind: 10, bigBlind: 20, minActionDelayMs: 0, llm: { mode: 'demo' }, ai: lib.slice(0, 5) }, { log: (l) => logs.push(l) });
    let quick = 0;
    game.on('quickReplies', ({ items }) => (quick += items.length));
    game.on('humanTurn', ({ legal: l, turnId }) => setImmediate(() => game.act(l.canRaise ? 'allin' : l.canCall ? 'call' : 'check', l.maxTo, 'test', turnId)));
    const over = new Promise((resolve) => game.once('gameOver', resolve));
    for (let i = 0; i < 300 && game.status !== 'gameOver'; i++) {
      assert.ok(game.nextHand('test').ok);
      await game.running;
    }
    const g = await over;
    assert.ok(g.taunt, 'end-screen line');
    assert.ok(quick > 0, 'quick replies');
    assert.ok(!logs.some((l) => /failed|fallback/i.test(l)), logs.find((l) => /failed|fallback/i.test(l)));
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('model auto-assignment: families first, one model for the rest, a small model for quick replies', () => {
  const chars = [
    { key: 'opus', name: 'Opus', hintModel: 'claude-opus-5-5' },
    { key: 'haiku', name: 'Haiku', hintModel: 'claude-haiku-5-5' },
    { key: 'gptsol', name: 'GPT Sol', hintModel: 'gpt-6.2-sol' },
    { key: 'grok', name: 'Grok', hintModel: 'grok-4.7' },
    { key: 'dsflash', name: 'DeepSeek Flash', hintModel: 'deepseek-flash' },
    { key: 'astra', name: 'Astra', hintModel: 'gpt-6.2-astra' },
  ];
  const ids = ['anthropic/claude-3-opus', 'anthropic/claude-opus-4.1', 'anthropic/claude-3.5-haiku', 'openai/gpt-4o', 'openai/gpt-5', 'openai/gpt-5-mini', 'openai/text-embedding-3-small', 'x-ai/grok-4', 'deepseek/deepseek-chat', 'deepseek/deepseek-r1'];
  const a = assignModels(chars, ids, 'openai/gpt-5');
  assert.equal(a.opus.model, 'anthropic/claude-opus-4.1');
  assert.equal(a.haiku.model, 'anthropic/claude-3.5-haiku');
  assert.equal(a.gptsol.model, 'openai/gpt-5');
  assert.equal(a.grok.model, 'x-ai/grok-4');
  assert.match(a.dsflash.model, /^deepseek\//);
  assert.equal(a.astra.matched, true);
  const local = assignModels(chars, ['qwen2.5:7b'], 'qwen2.5:7b');
  assert.deepEqual(local.opus, { model: 'qwen2.5:7b', matched: false });
  assert.ok(/mini|haiku|chat/.test(pickQuick(ids)), pickQuick(ids));
});

test('wizard save validation (applySetup / buildRoute)', () => {
  const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.example.json'), 'utf8'));
  assert.equal(base.llm.mode, 'demo');
  assert.equal(base.firstRun, true);
  assert.throws(() => applySetup(base, { preset: 'nope' }), /选择/);
  assert.throws(() => applySetup(base, { preset: 'openai', all: 'gpt-5' }), /API Key/);
  const savedEnv = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    assert.throws(() => applySetup(base, { preset: 'openai', useEnv: true, all: 'gpt-5' }), /OPENAI_API_KEY/);
    process.env.OPENAI_API_KEY = 'sk-env';
    const viaEnv = applySetup(base, { preset: 'openai', useEnv: true, all: 'gpt-5' });
    assert.deepEqual(viaEnv.llm.providers.openai, { type: 'openai-chat', baseUrl: 'https://api.openai.com/v1', apiKeyEnv: 'OPENAI_API_KEY' });
  } finally {
    if (savedEnv === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = savedEnv;
  }
  assert.throws(() => buildRoute({ preset: 'custom', baseUrl: 'ftp://x' }), /http/);
  assert.throws(() => applySetup({ ...base, ai: base.ai.map((a) => ({ ...a })) }, { preset: 'openrouter', apiKey: 'k', models: {} }), /选一个模型/);
  const next = applySetup(base, { preset: 'openrouter', apiKey: 'sk-or', models: { opus: 'anthropic/claude-opus-4.1', grok: 'demo' }, all: 'openai/gpt-5', quick: 'openai/gpt-5-mini' });
  assert.equal(next.llm.mode, undefined);
  assert.equal(next.firstRun, null); // removed by settings.save
  assert.equal(next.llm.providers.openrouter.apiKey, 'sk-or');
  assert.equal(next.llm.providers.openrouter.publicModels, true);
  assert.equal(next.llm.providers.deepseek.apiKeyEnv, 'DEEPSEEK_API_KEY'); // other providers are kept
  const opus = next.ai.find((a) => a.key === 'opus');
  assert.deepEqual([opus.provider, opus.model], ['openrouter', 'anthropic/claude-opus-4.1']);
  const grok = next.ai.find((a) => a.key === 'grok');
  assert.deepEqual([grok.provider, grok.model], [undefined, 'demo']);
  assert.equal(next.ai.find((a) => a.key === 'dsflash').model, 'openai/gpt-5');
  assert.deepEqual([next.quickReplyProvider, next.quickReplyModel], ['openrouter', 'openai/gpt-5-mini']);
  const local = applySetup(base, { preset: 'ollama', all: 'qwen2.5:7b' });
  assert.equal(local.llm.providers.ollama.auth, 'none');
  const demo = applySetup(next, { preset: 'demo' });
  assert.equal(demo.llm.mode, 'demo');
});

// ---------------------------------------------------------------- HTTP: the wizard against a real server
const freePort = () =>
  new Promise((resolve) => {
    const s = net.createServer().listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });

test('setup wizard over HTTP: first run → test a local endpoint → save; demo state; bad input rejected', { timeout: 30000 }, async () => {
  const m = await mock((req) => (req.url.endsWith('/models') ? { json: { data: [{ id: 'gpt-5' }, { id: 'gpt-5-mini' }, { id: 'claude-opus-4.1' }] } } : chatReply('{}')));
  const port = await freePort();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'holdem-setup-test-'));
  const file = path.join(dir, 'config.json');
  fs.copyFileSync(path.join(ROOT, 'config.example.json'), file);
  const child = spawn(process.execPath, [path.join(ROOT, 'src', 'server.js')], {
    cwd: ROOT,
    stdio: 'ignore',
    windowsHide: true,
    env: { ...process.env, HOLDEM_PORT: String(port), HOLDEM_CONFIG: file, HOLDEM_DATA: path.join(dir, 'data'), HOLDEM_LISTEN_HOST: '127.0.0.1' },
  });
  const call = async (method, url, body) => {
    const r = await fetch(`http://127.0.0.1:${port}${url}`, { method, headers: body ? { 'content-type': 'application/json', origin: `http://127.0.0.1:${port}` } : {}, body: body ? JSON.stringify(body) : undefined });
    return r.json();
  };
  try {
    let state;
    for (let i = 0; i < 100 && !state; i++) {
      state = await call('GET', '/state').catch(() => null);
      if (!state) await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(state, 'server did not start');
    assert.equal(state.setupPending, true);
    assert.equal(state.demo.all, true);
    assert.ok(state.players.filter((p) => p.kind === 'ai').every((p) => p.model === '体验模式'));
    const info = await call('GET', '/api/setup');
    assert.equal(info.firstRun, true);
    assert.equal(info.characters.length, 9);
    assert.ok(info.presets.some((p) => p.id === 'demo'));
    const bad = await call('POST', '/api/setup/test', { preset: 'custom', baseUrl: 'not a url' });
    assert.equal(bad.ok, false);
    const t = await call('POST', '/api/setup/test', { preset: 'custom', baseUrl: `${m.url}/v1`, apiKey: 'sk-secret-123' });
    assert.equal(t.ok, true, t.error);
    assert.equal(t.assign.opus.model, 'claude-opus-4.1');
    assert.equal(t.assign.gptsol.model, 'gpt-5');
    assert.equal(m.requests.at(-1).headers.authorization, 'Bearer sk-secret-123');
    const noModel = await call('POST', '/api/setup/save', { preset: 'custom', baseUrl: `${m.url}/v1`, models: {} });
    assert.equal(noModel.ok, false);
    const saved = await call('POST', '/api/setup/save', { preset: 'custom', baseUrl: `${m.url}/v1`, apiKey: 'sk-secret-123', models: Object.fromEntries(Object.entries(t.assign).map(([k, v]) => [k, v.model])), all: t.all, quick: t.quick });
    assert.equal(saved.ok, true, saved.error);
    const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(cfg.firstRun, undefined);
    assert.equal(cfg.llm.mode, undefined);
    assert.equal(cfg.llm.providers.custom.apiKey, 'sk-secret-123');
    assert.ok(cfg.ai.every((a) => a.provider === 'custom'));
    assert.equal(cfg.quickReplyProvider, 'custom');
    const after = await call('GET', '/state');
    assert.equal(after.setupPending, false);
    assert.equal(after.demo, null);
    const pub = await call('GET', '/api/config');
    assert.ok(!JSON.stringify(pub).includes('sk-secret-123'));
    // Back to demo mode.
    assert.equal((await call('POST', '/api/setup/save', { preset: 'demo' })).ok, true);
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).llm.mode, 'demo');
  } finally {
    child.kill();
    await m.close();
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {}
  }
});
