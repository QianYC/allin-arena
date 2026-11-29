// First-run setup (「模型接口」向导): provider presets, environment / Ollama detection, model auto-assignment for the
// characters, and turning the wizard's answers into a config. The HTTP side lives in src/settings.js
// (GET /api/setup, POST /api/setup/test, POST /api/setup/save — host only).
import { listModels, probeRoute, ROUTE_TYPES } from './ai.js';

// Each preset becomes llm.providers[id] and every character gets `provider: id`. env: the API-key variable the
// wizard offers instead of writing the key into config.json.
export const PRESETS = {
  openai: { label: 'OpenAI', type: 'openai-chat', baseUrl: 'https://api.openai.com/v1', env: 'OPENAI_API_KEY', needsKey: true, keyUrl: 'https://platform.openai.com/api-keys', desc: 'GPT 系列，官方接口' },
  openrouter: { label: 'OpenRouter', type: 'openai-chat', baseUrl: 'https://openrouter.ai/api/v1', env: 'OPENROUTER_API_KEY', needsKey: true, publicModels: true, keyCheck: '/key', keyUrl: 'https://openrouter.ai/keys', desc: '一个 Key 用遍 Claude / GPT / Grok / DeepSeek 等几百个模型' },
  anthropic: { label: 'Anthropic', type: 'anthropic-messages', baseUrl: 'https://api.anthropic.com', modelsUrl: 'https://api.anthropic.com/v1/models', env: 'ANTHROPIC_API_KEY', needsKey: true, keyUrl: 'https://console.anthropic.com/settings/keys', desc: 'Claude 系列，官方接口' },
  deepseek: { label: 'DeepSeek', type: 'openai-chat', baseUrl: 'https://api.deepseek.com', env: 'DEEPSEEK_API_KEY', needsKey: true, keyUrl: 'https://platform.deepseek.com/api_keys', desc: 'DeepSeek 官方接口，便宜好用' },
  ollama: { label: 'Ollama（本地）', type: 'openai-chat', baseUrl: 'http://127.0.0.1:11434/v1', needsKey: false, editUrl: true, desc: '在自己电脑上跑开源模型，不需要 Key' },
  custom: { label: '其他兼容 OpenAI 的接口', type: 'openai-chat', baseUrl: '', needsKey: false, editUrl: true, editType: true, desc: 'LM Studio、vLLM、Groq、各类网关……填地址即可' },
  demo: { label: '免 Key 体验', desc: '不接任何大模型，角色按各自牌风出牌、说预设台词，马上就能玩' },
};
const PRESET_ORDER = ['openai', 'openrouter', 'anthropic', 'deepseek', 'ollama', 'custom', 'demo'];

// Startup / wizard-open detection: which env keys are set (never their values) and whether Ollama answers.
let ollamaCache = { at: 0, up: false };
export async function detect({ fetchImpl = fetch } = {}) {
  const env = Object.fromEntries(PRESET_ORDER.filter((id) => PRESETS[id].env).map((id) => [id, Boolean(process.env[PRESETS[id].env])]));
  if (Date.now() - ollamaCache.at > 15000) {
    let up = false;
    try {
      const r = await fetchImpl('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(800) });
      up = r.ok;
      await r.body?.cancel().catch(() => {});
    } catch {}
    ollamaCache = { at: Date.now(), up };
  }
  const suggested = ['openrouter', 'openai', 'anthropic', 'deepseek'].find((id) => env[id]) ?? (ollamaCache.up ? 'ollama' : 'demo');
  return { env, ollama: ollamaCache.up, suggested };
}

export function presetList(detected) {
  return PRESET_ORDER.map((id) => {
    const p = PRESETS[id];
    return { id, label: p.label, desc: p.desc, type: p.type, baseUrl: p.baseUrl, env: p.env, needsKey: Boolean(p.needsKey), editUrl: Boolean(p.editUrl), editType: Boolean(p.editType), keyUrl: p.keyUrl, envSet: Boolean(detected?.env?.[id]), running: id === 'ollama' ? Boolean(detected?.ollama) : undefined };
  });
}

// The provider entry (llm.providers[id]) for the wizard's answers. `saved`: the entry already in the config, whose
// key is kept when the key box is left blank. Throws a user-facing message when something is missing.
export function buildRoute(input, saved) {
  const id = input?.preset;
  const p = PRESETS[id];
  if (!p || id === 'demo') throw new Error('请选择一种接入方式');
  const type = p.editType && ROUTE_TYPES.includes(input.type) ? input.type : p.type;
  const baseUrl = String((p.editUrl && input.baseUrl) || p.baseUrl || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^/\s]+/i.test(baseUrl)) throw new Error('接口地址要以 http:// 或 https:// 开头');
  const route = { type, baseUrl };
  if (p.modelsUrl) route.modelsUrl = p.modelsUrl;
  if (p.publicModels) route.publicModels = true;
  const key = String(input.apiKey ?? '').trim();
  if (input.useEnv && p.env) {
    if (!process.env[p.env]) throw new Error(`没有检测到环境变量 ${p.env}：设好后重启游戏，或直接填写 Key`);
    route.apiKeyEnv = p.env;
  } else if (key) route.apiKey = key;
  else if (saved?.apiKey && saved.baseUrl === baseUrl) route.apiKey = saved.apiKey;
  else if (p.needsKey) throw new Error(`请填写 ${p.label} 的 API Key${p.env ? `（或设置环境变量 ${p.env}）` : ''}`);
  else route.auth = 'none';
  return route;
}

// ---------------------------------------------------------------- model auto-assignment
const NOT_CHAT = /embed|whisper|tts|audio|realtime|transcri|moderation|image|dall-?e|vision-preview|search|rerank|guard|computer-use|codex|instruct$/i;
export const chatModels = (ids) => ids.filter((m) => typeof m === 'string' && m && !NOT_CHAT.test(m));
const FAMILIES = ['opus', 'sonnet', 'haiku', 'claude', 'gpt', 'grok', 'deepseek', 'gemini', 'llama', 'qwen', 'mistral', 'kimi', 'glm'];
const SMALL = /mini|flash|haiku|nano|lite|fast|small|tiny|(^|[^0-9])(1|3|7|8)b\b|chat$/i;
const BIG = /opus|pro|max|large|ultra|sonnet|(^|[^0-9])(70|72|405|671)b\b|reasoner/i;
const familyOf = (s) => FAMILIES.find((f) => String(s ?? '').toLowerCase().includes(f));
const shortId = (m) => m.toLowerCase().replace(/^.*\//, '');
// Version-ish number in an id ("claude-opus-4.1" → 4.1, "gpt-4o" → 4) to prefer the newest model.
const versionOf = (m) => {
  // Drop Ollama-style tags (":8b") and parameter sizes ("70b") first: they are not versions.
  const id = shortId(m)
    .replace(/:[^:]*$/, '')
    .replace(/\d{4}-?\d{2}-?\d{2}/g, '')
    .replace(/\d+(\.\d+)?b\b/g, '')
    .replace(/(\d+)-(\d)(?=\D|$)/g, '$1.$2'); // claude-3-7-sonnet → 3.7
  const n = id.match(/\d+(\.\d+)?/g)?.map(Number).filter((x) => x < 100) ?? [];
  return n.length ? Math.max(...n) : 0;
};
const isDated = (m) => /\d{4}-?\d{2}-?\d{2}|preview|exp|beta|alpha|:free/i.test(m);
// Parameter count of local models ("qwen2.5:7b", "llama-3.1-70b") in billions, or null.
const sizeOf = (m) => {
  const x = /(?:^|[^a-z0-9.])(\d+(?:\.\d+)?)b\b/i.exec(shortId(m));
  return x ? Number(x[1]) : null;
};
const isSmall = (m) => SMALL.test(shortId(m)) || (sizeOf(m) !== null && sizeOf(m) <= 9);

function rank(list, wantSmall) {
  return list
    .map((m) => {
      const size = Math.min(sizeOf(m) ?? 0, 100);
      const score = versionOf(m) * 10 + (isSmall(m) === wantSmall ? 30 : 0) + (BIG.test(shortId(m)) && !wantSmall ? 5 : 0) + (wantSmall ? -size : size) * 0.2 - (isDated(m) ? 8 : 0) - shortId(m).length * 0.05;
      return { m, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.m);
}

// A good all-round model for "one model for everyone": a mid/large chat model of the newest family version.
export function pickDefault(ids) {
  const list = chatModels(ids);
  return rank(list, false)[0] ?? ids[0] ?? '';
}

// The cheapest / fastest-looking model (quick replies); thinking models (r1, reasoner, o-series) are slow for that.
const THINKING = /(^|[-/:])r1\b|reasoner|thinking|(^|\/)o\d/i;
export function pickQuick(ids) {
  const all = chatModels(ids);
  const list = all.filter((m) => !THINKING.test(shortId(m))).length ? all.filter((m) => !THINKING.test(shortId(m))) : all;
  const small = list.filter(isSmall);
  return rank(small.length ? small : list, true)[0] ?? '';
}

// For each character: a model of her own family (opus / sonnet / haiku → Claude, gpt → GPT, grok, deepseek, …) when
// the provider has one, else `fallback`. hint: the character's key, name and library model id.
export function assignModels(characters, ids, fallback = pickDefault(ids)) {
  const list = chatModels(ids);
  const out = {};
  for (const c of characters) {
    const hint = `${c.key ?? ''} ${c.name ?? ''} ${c.hintModel ?? c.model ?? ''}`.toLowerCase();
    const fam = familyOf(hint);
    let pool = fam ? list.filter((m) => m.toLowerCase().includes(fam)) : [];
    // A Claude tier name with no tier-specific model: any Claude.
    if (!pool.length && ['opus', 'sonnet', 'haiku'].includes(fam)) pool = list.filter((m) => /claude/i.test(m));
    const wantSmall = /haiku|flash|mini|lite|fast/.test(hint);
    // Same family, but prefer the exact library model id when the provider has it.
    const exact = list.find((m) => shortId(m) === String(c.hintModel ?? c.model ?? '').toLowerCase());
    const model = exact ?? rank(pool, wantSmall)[0];
    out[c.key] = model ? { model, matched: true } : { model: fallback, matched: false };
  }
  return out;
}

// What the wizard lists and preselects after a successful connection test.
export async function testSetup(input, { saved, characters, llm = {} } = {}) {
  const route = buildRoute(input, saved);
  const p = PRESETS[input.preset];
  const named = { ...route, name: input.preset };
  if (p.keyCheck && (route.apiKey || route.apiKeyEnv)) {
    const status = await probeRoute(llm, { ...named, publicModels: false }, p.keyCheck);
    if (status === 401 || status === 403) throw new Error('API Key 无效（接口返回 401）');
  }
  const ids = await listModels(llm, named);
  const models = chatModels(ids);
  if (!models.length) throw new Error(ids.length ? '接口上没有可用的对话模型' : `接口没有列出任何模型${input.preset === 'ollama' ? '（先 ollama pull 一个模型）' : ''}`);
  const all = pickDefault(models);
  return { models, all, quick: pickQuick(models) || all, assign: assignModels(characters ?? [], models, all) };
}

// The next config for the wizard's answers (pure: the caller validates and writes it).
// input: { preset, apiKey?, useEnv?, baseUrl?, type?, models: { [characterKey]: modelId }, all?, quick?, quickReplies? }
export function applySetup(config, input) {
  const next = structuredClone(config);
  next.llm = isObj(next.llm) ? next.llm : {};
  // Through settings.save(): null removes a top-level key (the first-run marker).
  next.firstRun = null;
  if (input?.quickReplies === false) next.quickReplies = false;
  else if (input?.quickReplies === true) next.quickReplies = true;
  if (input?.preset === 'demo') {
    next.llm.mode = 'demo';
    return next;
  }
  const id = input?.preset;
  const route = buildRoute(input, config.llm?.providers?.[id]);
  delete next.llm.mode;
  next.llm.providers = { ...(isObj(next.llm.providers) ? next.llm.providers : {}), [id]: route };
  const chosen = isObj(input.models) ? input.models : {};
  const all = String(input.all ?? '').trim();
  if (!Array.isArray(next.ai) || !next.ai.length) throw new Error('阵容里没有角色');
  for (const a of next.ai) {
    const m = String(chosen[a.key] ?? '').trim() || all;
    if (!m) throw new Error(`请给 ${a.name} 选一个模型`);
    if (m === 'demo') {
      a.model = 'demo';
      delete a.provider;
    } else {
      a.model = m;
      a.provider = id;
    }
  }
  const quick = String(input.quick ?? '').trim() || all || next.ai[0].model;
  if (quick === 'demo') {
    next.quickReplyModel = 'demo';
    next.quickReplyProvider = null;
  } else {
    next.quickReplyModel = quick;
    next.quickReplyProvider = id;
  }
  return next;
}

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
