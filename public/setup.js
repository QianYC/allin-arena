// 模型接口向导 (setup wizard): pick a provider (or 免 Key 体验), enter a key / address, test the connection, let the
// characters get models auto-assigned, save config.json. Opens by itself on the first run (state.setupPending).
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

const TYPES = [
  ['openai-chat', 'OpenAI Chat Completions（/chat/completions，最通用）'],
  ['openai-responses', 'OpenAI Responses（/responses）'],
  ['anthropic-messages', 'Anthropic Messages（/v1/messages）'],
];
const DEMO = 'demo';

let info = null; // GET /api/setup
let step = 'pick'; // pick → connect → assign (demo: pick → confirm)
let preset = null;
let form = {};
let test = null; // { models, all, quick, assign }
let choice = {}; // { models: {key: id}, all, quick, quickReplies }
let busy = false;
let onDone = null;

async function api(url, body) {
  const r = await fetch(url, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return r.json().catch(() => ({ ok: false, error: `HTTP ${r.status}` }));
}

const presetOf = (id) => info?.presets.find((p) => p.id === id);

function status(msg, bad = false) {
  const el = $('setupStatus');
  if (!el) return;
  el.textContent = msg ?? '';
  el.className = bad ? 'bad' : '';
}

function stepsBar() {
  const names = preset === DEMO ? [['pick', '选择方式'], ['confirm', '开始体验']] : [['pick', '选择方式'], ['connect', '连接测试'], ['assign', '分配模型']];
  const at = names.findIndex(([k]) => k === step);
  return `<div class="wsteps">${names.map(([k, label], i) => `<span class="${i === at ? 'on' : i < at ? 'done' : ''}">${i + 1} · ${label}</span>`).join('<b>›</b>')}</div>`;
}

function pickStep() {
  const cards = info.presets
    .map((p) => {
      const tags = [
        p.id === info.detected.suggested ? '<i class="rec">推荐</i>' : '',
        p.envSet ? `<i class="ok">✓ 已检测到 ${esc(p.env)}</i>` : '',
        p.running ? '<i class="ok">✓ 正在运行</i>' : '',
        !info.firstRun && (info.current.providers ?? []).includes(p.id) ? '<i>已配置过</i>' : '',
      ].join('');
      return `<button type="button" class="wcard ${preset === p.id ? 'on' : ''} ${p.id === DEMO ? 'demo' : ''}" data-preset="${esc(p.id)}">
        <b>${esc(p.label)}</b><span>${esc(p.desc)}</span><div class="wtags">${tags}</div></button>`;
    })
    .join('');
  return `<p class="wlead">${info.firstRun ? '欢迎！先选一种方式让桌上的角色「动起来」——自带 API Key、用本地模型，或者先免 Key 体验一下。' : '重新选择角色们使用的模型接口。'}</p>
    <div class="wgrid">${cards}</div>
    <p class="snote">Key 只保存在这台电脑的 <code>config.json</code> 里（也可以改用环境变量），只会发给你选的接口。之后随时可以在「⚙ 设置 → 模型接口」里重新打开这个向导。</p>`;
}

function confirmStep() {
  return `<div class="wdemo">
    <div class="big">🎭 免 Key 体验</div>
    <p>不连接任何大模型，也不需要网络：每个角色仍然按<b>自己的牌风</b>出牌（紧凶、陷阱、跟注站、疯子……），牌桌发言、场外吐槽、出局台词和你的快速发言都来自内置的人设台词库。</p>
    <p class="muted">页面顶部会显示「体验模式 · 未接入大模型」。想让角色真正思考、和你斗嘴时，点它就能回到这个向导。</p>
  </div>`;
}

function connectStep() {
  const p = presetOf(preset);
  const savedKey = info.current.keys?.[preset];
  const envOk = p.env && p.envSet;
  const useEnv = form.useEnv ?? Boolean(envOk);
  const keyBox = `<label class="sf wide">API Key${p.needsKey ? '' : '（可选）'}
      <input id="wKey" type="password" autocomplete="off" value="${esc(form.apiKey ?? '')}" ${useEnv && envOk ? 'disabled' : ''} placeholder="${savedKey ? '已保存过，留空沿用' : p.needsKey ? '粘贴你的 API Key' : '本地服务一般不需要'}">
      ${p.keyUrl ? `<small>还没有？<a href="${esc(p.keyUrl)}" target="_blank" rel="noopener">去 ${esc(p.label)} 创建一个 Key ↗</a></small>` : ''}</label>`;
  const env = p.env
    ? `<label class="sf chk wide"><input type="checkbox" id="wEnv" ${useEnv && envOk ? 'checked' : ''} ${envOk ? '' : 'disabled'}> 使用环境变量 <code>${esc(p.env)}</code>（Key 不写入 config.json）${envOk ? '' : '<small>——没有检测到这个变量；设好后重启游戏即可</small>'}</label>`
    : '';
  const url = p.editUrl ? `<label class="sf wide">接口地址（base URL）<input id="wUrl" value="${esc(form.baseUrl ?? p.baseUrl ?? '')}" placeholder="http://127.0.0.1:1234/v1"><small>${preset === 'ollama' ? 'Ollama 默认 http://127.0.0.1:11434/v1' : '例如 LM Studio http://127.0.0.1:1234/v1、vLLM http://127.0.0.1:8000/v1、Groq https://api.groq.com/openai/v1'}</small></label>` : `<div class="sf wide">接口地址<code class="wurl">${esc(p.baseUrl)}</code></div>`;
  const type = p.editType ? `<label class="sf wide">接口类型<select id="wType">${TYPES.map(([v, t]) => `<option value="${v}" ${(form.type ?? 'openai-chat') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : '';
  const hint =
    preset === 'ollama'
      ? `<p class="snote">${p.running ? '✓ 检测到 Ollama 正在运行。还没有模型的话先拉一个' : '⚠ 没有检测到 Ollama（127.0.0.1:11434）。先安装 <a href="https://ollama.com" target="_blank" rel="noopener">Ollama</a>，再拉一个模型'}，例如 <code>ollama pull qwen2.5:7b</code>。小模型不支持工具调用时会自动改用普通提示词。</p>`
      : preset === 'openrouter'
        ? '<p class="snote">OpenRouter 的模型列表是公开的，测试时会顺便检查 Key 是否有效。</p>'
        : '';
  return `<p class="wlead">连接 <b>${esc(p.label)}</b></p>
    <div class="sgrid">${url}${type}${p.env || p.needsKey || p.editUrl ? keyBox : ''}${env}</div>
    ${hint}
    <div class="sbtns"><button type="button" id="wTest" class="primary" ${busy ? 'disabled' : ''}>${busy ? '连接中…' : '🔌 测试连接并读取模型'}</button></div>`;
}

function modelOptions(selected, { demo = true } = {}) {
  const list = test?.models ?? [];
  const opts = list.map((m) => `<option value="${esc(m)}" ${m === selected ? 'selected' : ''}>${esc(m)}</option>`).join('');
  return `${opts}${demo ? `<option value="${DEMO}" ${selected === DEMO ? 'selected' : ''}>🎭 体验模式（不调用模型）</option>` : ''}`;
}

function assignStep() {
  const rows = info.characters
    .map((c) => {
      const m = choice.models[c.key] ?? choice.all;
      const auto = test.assign?.[c.key];
      const tag = m === DEMO ? '<i>体验</i>' : auto?.matched && auto.model === m ? '<i class="ok">自动匹配</i>' : m === choice.all ? '<i>统一模型</i>' : '<i>手动</i>';
      const face = c.portrait ? `<img src="${esc(c.portrait)}" alt="">` : `<span>${esc(c.avatar ?? '🤖')}</span>`;
      return `<div class="wrow"><div class="wface" style="--c:${esc(c.color ?? '#58a6ff')}">${face}</div><div class="wname"><b>${esc(c.name)}</b><small>${esc(c.title ?? '')}</small></div>
        <select data-char="${esc(c.key)}">${modelOptions(m)}</select>${tag}</div>`;
    })
    .join('');
  return `<p class="wlead">✓ 连接成功，读到 <b>${test.models.length}</b> 个对话模型。按角色的「出身」自动配好了模型，也可以逐个修改。</p>
    <div class="wall"><label class="sf">统一模型<select id="wAll">${modelOptions(choice.all, { demo: false })}</select></label><button type="button" id="wAllApply">全部角色都用这个模型</button><button type="button" id="wAuto" class="ghost">恢复自动匹配</button></div>
    <div class="wrows">${rows}</div>
    <h4 class="shead">💬 你的快速发言</h4>
    <div class="wall"><label class="sf chk"><input type="checkbox" id="wQuickOn" ${choice.quickReplies ? 'checked' : ''}> 轮到我时生成 5 句可以一键发送的台词</label>
      <label class="sf">用哪个模型（建议又快又便宜的）<select id="wQuick" ${choice.quickReplies ? '' : 'disabled'}>${modelOptions(choice.quick).replace('🎭 体验模式（不调用模型）', '🎭 预设台词（不调用模型）')}</select></label></div>
    <p class="snote">保存后会写入 config.json 并开一局新的牌局。不支持工具调用的模型会自动改用「全部信息写进提示词」的方式；调用失败时由内置策略代打（界面标「⚙托管」）。</p>`;
}

function render() {
  const body = $('setupBody');
  if (!body || !info) return;
  body.innerHTML = stepsBar() + (step === 'pick' ? pickStep() : step === 'confirm' ? confirmStep() : step === 'connect' ? connectStep() : assignStep());
  const back = $('setupBack');
  const next = $('setupNext');
  back.classList.toggle('hidden', step === 'pick');
  next.disabled = busy || (step === 'pick' && !preset) || step === 'connect';
  next.classList.toggle('hidden', step === 'connect');
  next.textContent = step === 'pick' ? '下一步 →' : step === 'confirm' ? '🎭 开始体验' : '💾 保存并开新局';
  $('setupSkip').textContent = info.firstRun ? '先随便看看' : '关闭';
  bind(body);
}

function readForm() {
  if ($('wKey')) form.apiKey = $('wKey').value;
  if ($('wEnv')) form.useEnv = $('wEnv').checked;
  if ($('wUrl')) form.baseUrl = $('wUrl').value.trim();
  if ($('wType')) form.type = $('wType').value;
}

function bind(body) {
  body.querySelectorAll('[data-preset]').forEach((b) =>
    b.addEventListener('click', () => {
      if (preset !== b.dataset.preset) {
        form = {};
        test = null;
      }
      preset = b.dataset.preset;
      status('');
      render();
    }),
  );
  body.querySelector('[data-preset].on')?.addEventListener('dblclick', () => goNext());
  $('wEnv')?.addEventListener('change', () => {
    readForm();
    render();
  });
  $('wTest')?.addEventListener('click', runTest);
  $('wKey')?.addEventListener('keydown', (e) => e.key === 'Enter' && runTest());
  body.querySelectorAll('select[data-char]').forEach((s) =>
    s.addEventListener('change', () => {
      choice.models[s.dataset.char] = s.value;
      render();
    }),
  );
  $('wAll')?.addEventListener('change', (e) => (choice.all = e.target.value));
  $('wAllApply')?.addEventListener('click', () => {
    for (const c of info.characters) choice.models[c.key] = choice.all;
    render();
  });
  $('wAuto')?.addEventListener('click', () => {
    choice.models = Object.fromEntries(info.characters.map((c) => [c.key, test.assign?.[c.key]?.model ?? choice.all]));
    render();
  });
  $('wQuickOn')?.addEventListener('change', (e) => {
    choice.quickReplies = e.target.checked;
    render();
  });
  $('wQuick')?.addEventListener('change', (e) => (choice.quick = e.target.value));
}

async function runTest() {
  if (busy) return;
  readForm();
  busy = true;
  status('正在连接…');
  render();
  const r = await api('/api/setup/test', { preset, ...form });
  busy = false;
  if (!r.ok) {
    status(r.error ?? '连接失败', true);
    return render();
  }
  test = r;
  choice = { all: r.all, quick: r.quick, quickReplies: info.quickReplies, models: Object.fromEntries(info.characters.map((c) => [c.key, r.assign?.[c.key]?.model ?? r.all])) };
  step = 'assign';
  status('');
  render();
}

async function save() {
  if (busy) return;
  busy = true;
  status('保存中…');
  render();
  const payload = preset === DEMO ? { preset } : { preset, ...form, models: choice.models, all: choice.all, quick: choice.quick, quickReplies: choice.quickReplies };
  const r = await api('/api/setup/save', payload);
  busy = false;
  if (!r.ok) {
    status(r.error ?? '保存失败', true);
    return render();
  }
  form = {}; // drop the key from memory
  await api('/api/new-game', {});
  close();
  onDone?.();
}

function goNext() {
  if (step === 'pick') {
    if (!preset) return;
    step = preset === DEMO ? 'confirm' : 'connect';
    status('');
    return render();
  }
  if (step === 'confirm' || step === 'assign') save();
}

function goBack() {
  readForm();
  step = step === 'assign' ? 'connect' : 'pick';
  status('');
  render();
}

function close() {
  $('setupModal')?.classList.add('hidden');
  form = {};
}

// opts.onDone: called after a successful save (the page reloads its state).
export async function openSetup(opts = {}) {
  onDone = opts.onDone ?? onDone;
  const r = await api('/api/setup');
  if (!r.ok) return alert(r.error ?? '读取向导信息失败');
  info = r;
  step = 'pick';
  preset = opts.preset ?? (r.firstRun ? r.detected.suggested : null);
  form = {};
  test = null;
  busy = false;
  $('setupModal').classList.remove('hidden');
  status(r.firstRun ? '还没有 config.json：选好之后会自动创建。' : '');
  render();
}

export function initSetup() {
  const modal = $('setupModal');
  if (!modal) return;
  modal.innerHTML = `<div class="mpanel setup">
    <div class="mhead"><b>🚀 接入大模型</b><span class="muted">让桌上的角色由真正的大模型驱动</span></div>
    <div id="setupBody" class="mbody"></div>
    <div class="mfoot"><span id="setupStatus"></span><button type="button" id="setupSkip" class="ghost">先随便看看</button><button type="button" id="setupBack" class="ghost">← 上一步</button><button type="button" id="setupNext" class="primary">下一步 →</button></div>
  </div>`;
  $('setupNext').onclick = goNext;
  $('setupBack').onclick = goBack;
  $('setupSkip').onclick = () => {
    // Skipping the first-run wizard: do not open it again in this browser tab.
    try {
      sessionStorage.setItem('holdem.setupSkipped', '1');
    } catch {}
    close();
  };
}

export const setupSkipped = () => {
  try {
    return sessionStorage.getItem('holdem.setupSkipped') === '1';
  } catch {
    return false;
  }
};
