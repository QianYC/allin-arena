// Settings panel: game rules, AI roster (models, personas, art, stickers), sticker set and model endpoint.
import { openSetup } from './setup.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

let draft = null;
let art = {};
let hasApiKey = false;
let maxAi = 9;
let library = []; // default characters (characters.json) that can be added back or restored
let models = [];
let providerModels = {}; // extra providers (llm.providers): name -> model ids
let tab = 'game';
let open = null; // index of the expanded AI card
let dirty = false; // unsaved changes in the draft
const jobs = {}; // key -> {id, stage, status}
// Sticker ids become file names (same rule as the server) and keys of config.stickers.
const STICKER_ID_RE = /^[^\\/:*?"<>|.\s][^\\/:*?"<>|.]{0,39}$/;
// Playing styles (mirrors src/style.js STYLE_PRESETS): preset name, label, description, slider keys.
const STYLE_PRESETS = {
  tag: { vpip: 0.2, pfr: 0.75, agg: 0.7, bluff: 0.12, cbet: 0.65, slow: 0.1, call: 0.25, risk: 0.4, tilt: 0.1, label: '紧凶', desc: '只玩好牌，但一出手就主动加注；很少诈唬' },
  trapper: { vpip: 0.26, pfr: 0.45, agg: 0.45, bluff: 0.15, cbet: 0.45, slow: 0.55, call: 0.45, risk: 0.5, tilt: 0.2, label: '陷阱型', desc: '强牌爱慢打、过牌加注，喜欢设套' },
  station: { vpip: 0.45, pfr: 0.2, agg: 0.2, bluff: 0.08, cbet: 0.3, slow: 0.2, call: 0.85, risk: 0.55, tilt: 0.5, label: '跟注站', desc: '不服输，烂牌也爱跟到底，很难被诈唬走' },
  bigpot: { vpip: 0.32, pfr: 0.6, agg: 0.75, bluff: 0.25, cbet: 0.6, slow: 0.15, call: 0.5, risk: 0.7, tilt: 0.4, label: '贪婪大底池', desc: '爱抢底池、爱超额下注，强牌一定把底池做大' },
  balanced: { vpip: 0.24, pfr: 0.7, agg: 0.6, bluff: 0.3, cbet: 0.6, slow: 0.25, call: 0.35, risk: 0.5, tilt: 0.05, label: '平衡型', desc: '价值下注和诈唬按比例混着来，最难读' },
  mystic: { vpip: 0.33, pfr: 0.5, agg: 0.55, bluff: 0.35, cbet: 0.5, slow: 0.35, call: 0.45, risk: 0.5, tilt: 0.25, label: '随机神秘型', desc: '按「星象」做混合策略，同样的牌这次跟、下次加' },
  maniac: { vpip: 0.62, pfr: 0.7, agg: 0.9, bluff: 0.55, cbet: 0.85, slow: 0.05, call: 0.55, risk: 0.9, tilt: 0.8, label: '疯子', desc: '极松极凶，频繁诈唬、加注和全下' },
  nit: { vpip: 0.14, pfr: 0.6, agg: 0.35, bluff: 0.12, cbet: 0.4, slow: 0.2, call: 0.2, risk: 0.3, tilt: 0.15, label: '紧弱摸鱼', desc: '大多数时候弃牌，只玩很强的牌，偶尔憋个大诈唬' },
  lag: { vpip: 0.4, pfr: 0.75, agg: 0.8, bluff: 0.4, cbet: 0.75, slow: 0.05, call: 0.4, risk: 0.85, tilt: 0.6, label: '松凶推土机', desc: '出手快、玩得多、爱先手全下施压' },
  reader: { vpip: 0.28, pfr: 0.65, agg: 0.6, bluff: 0.3, cbet: 0.6, slow: 0.2, call: 0.4, risk: 0.55, tilt: 0.3, label: '读人剥削型', desc: '看对手数据下手：偷紧手、不诈唬跟注站、给疯子设套' },
};
const STYLE_SLIDERS = [
  ['vpip', '入池范围（玩前 x% 的起手牌）'],
  ['pfr', '加注比例（入池时主动加注的比例）'],
  ['agg', '激进度'],
  ['bluff', '诈唬频率（没牌时偷池）'],
  ['cbet', '翻牌持续下注'],
  ['slow', '强牌慢打倾向'],
  ['call', '跟注倾向（牌差也跟）'],
  ['risk', '冒险程度（愿意全下）'],
  ['tilt', '情绪化（输大池后容易上头）'],
];
const SIZINGS = { small: '小额试探（1/3–1/2 池）', standard: '标准（2/3 池）', overbet: '超额下注（1–1.5 池）', mixed: '大小混用' };
function styleBlock(i) {
  const st = draft.ai[i].style ?? {};
  const preset = STYLE_PRESETS[st.preset] ?? STYLE_PRESETS.balanced;
  const val = (k) => st[k] ?? preset[k] ?? 0.5;
  const opts = Object.entries(STYLE_PRESETS).map(([k, v]) => `<option value="${k}" ${(st.preset ?? 'balanced') === k ? 'selected' : ''}>${v.label} — ${v.desc}</option>`).join('');
  const sliders = STYLE_SLIDERS.map(([k, label]) => `<label class="stslider"><span>${label} <b class="rval">${Math.round(val(k) * 100)}%</b></span><input type="range" min="0" max="100" step="5" value="${Math.round(val(k) * 100)}" data-bind="ai.${i}.style.${k}" data-type="number" data-range="1"></label>`).join('');
  return `<details class="gen" open><summary>🎲 牌风（她怎么打牌）</summary>
    <div class="sgrid"><label class="sf wide">预设牌风<select data-bind="ai.${i}.style.preset">${opts}</select><small>${esc(preset?.desc ?? '')}</small></label></div>
    <div class="sgrid">${sliders}</div>
    ${select('下注习惯', `ai.${i}.style.sizing`, Object.entries(SIZINGS).map(([k, v]) => [k, v]), '')}
    <small>滑块 0–100，是相对预设的覆盖值；改回「预设」会恢复该预设的默认参数。</small>
  </details>`;
}


async function api(url, body, opts = {}) {
  const r = await fetch(url, body === undefined ? opts : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), ...opts });
  return r.json().catch(() => ({ ok: false, error: `HTTP ${r.status}` }));
}

function status(msg, bad = false) {
  const el = $('setStatus');
  el.textContent = msg ?? (bad ? '操作失败' : '');
  el.className = bad ? 'bad' : '';
}
function markDirty() {
  dirty = true;
  status('有未保存的修改');
}

function slug(s, i) {
  const k = String(s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return k || `ai${i + 1}`;
}

function get(obj, pathStr) {
  return pathStr.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
function set(obj, pathStr, value) {
  const keys = pathStr.split('.');
  let o = obj;
  for (const k of keys.slice(0, -1)) o = o[k] ??= {};
  o[keys.at(-1)] = value;
}

// ---------------------------------------------------------------- field helpers
const field = (label, pathStr, { type = 'text', hint = '', attrs = '' } = {}) => {
  const v = get(draft, pathStr);
  const bind = esc(pathStr);
  if (type === 'bool') return `<label class="sf chk"><input type="checkbox" data-bind="${bind}" data-type="bool" ${v ? 'checked' : ''}> ${label}${hint ? `<small>${hint}</small>` : ''}</label>`;
  if (type === 'textarea') return `<label class="sf wide">${label}<textarea data-bind="${bind}" rows="3" ${attrs}>${esc(v)}</textarea>${hint ? `<small>${hint}</small>` : ''}</label>`;
  return `<label class="sf">${label}<input data-bind="${bind}" data-type="${type}" type="${type === 'number' ? 'number' : type === 'color' ? 'color' : type === 'password' ? 'password' : 'text'}" value="${esc(v)}" ${attrs}>${hint ? `<small>${hint}</small>` : ''}</label>`;
};
const select = (label, pathStr, options, hint = '') =>
  `<label class="sf">${label}<select data-bind="${esc(pathStr)}">${options.map(([v, t]) => `<option value="${esc(v)}" ${String(get(draft, pathStr) ?? '') === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>${hint ? `<small>${hint}</small>` : ''}</label>`;

// Model picker: every model the endpoint lists (GET {baseUrl}/models), grouped by family, plus a custom id.
// (A text box with a <datalist> only suggests entries matching what is already typed, so it looked incomplete.)
const CUSTOM = '__custom__';
const isImageModel = (m) => /image|dall-?e|flux|diffusion/i.test(m);
const isChatModel = (m) => !/embedding|whisper|tts|moderation/i.test(m) && !isImageModel(m);
function family(m) {
  const id = m.toLowerCase().replace(/^.*\//, '');
  const head = id.split(/[-_.\d]/)[0];
  return head || '其他';
}
function modelSelect(label, pathStr, { kind = 'chat', withProviders = false, providerPath } = {}) {
  // AI seats (and the quick-reply model) may use another provider: the option value is then "provider::model",
  // stored as <base>.provider (or providerPath). "demo" = 体验模式, no model call.
  const provPath = withProviders ? (providerPath ?? `${pathStr.replace(/\.model$/, '')}.provider`) : null;
  const prov = provPath ? get(draft, provPath) : null;
  const value = prov ? `${prov}::${get(draft, pathStr) ?? ''}` : String(get(draft, pathStr) ?? '');
  const list = models.filter(kind === 'image' ? isImageModel : isChatModel);
  // A provider model is listed in its own group below, not among the default endpoint's models.
  const all = value && value !== 'demo' && !prov && !list.includes(value) ? [value, ...list] : list;
  const groups = new Map();
  for (const m of all) {
    const f = family(m);
    if (!groups.has(f)) groups.set(f, []);
    groups.get(f).push(m);
  }
  let opts = [...groups]
    .map(([f, ms]) => `<optgroup label="${esc(f)}">${ms.map((m) => `<option value="${esc(m)}" ${m === value ? 'selected' : ''}>${esc(m)}</option>`).join('')}</optgroup>`)
    .join('');
  if (withProviders)
    for (const [name, ids] of Object.entries(providerModels)) {
      const all = prov === name && !ids.includes(get(draft, pathStr)) ? [get(draft, pathStr), ...ids] : ids;
      opts += `<optgroup label="${esc(name)}（独立提供方）">${all.map((m) => `<option value="${esc(`${name}::${m}`)}" ${`${name}::${m}` === value ? 'selected' : ''}>${esc(m)}</option>`).join('')}</optgroup>`;
    }
  if (withProviders) opts += `<option value="demo" ${value === 'demo' ? 'selected' : ''}>🎭 体验模式（不调用模型）</option>`;
  const hint = models.length || Object.keys(providerModels).length ? '' : '<small>还没读到模型列表：到「模型接口」页点「测试连接」</small>';
  return `<label class="sf">${label}<select data-model="${esc(pathStr)}" ${provPath ? `data-provider="${esc(provPath)}"` : ''}>${value ? '' : '<option value="" selected>（请选择）</option>'}${opts}<option value="${CUSTOM}">✎ 自定义模型 id…</option></select>${hint}</label>`;
}

// ---------------------------------------------------------------- tabs
function gameTab() {
  return `<div class="sgrid">
    ${field('你的名字', 'humanName')}
    ${field('起始筹码', 'startingStack', { type: 'number' })}
    ${field('小盲', 'smallBlind', { type: 'number' })}
    ${field('大盲', 'bigBlind', { type: 'number' })}
    ${field('每隔几手升一级盲注（0 = 不升）', 'handsPerLevel', { type: 'number' })}
    <label class="sf wide">盲注级别（小盲/大盲，逗号分隔；留空 = 按起始小盲自动生成，最后一级之后每级翻倍）<input id="blindLevelsText" value="${esc((draft.blindLevels ?? []).map(([s, b]) => `${s}/${b}`).join(', '))}" placeholder="10/20, 15/30, 20/40, 30/60, 50/100, 75/150, 100/200"></label>
    ${select('结算画面风格', 'defeatStyle', [['flirty', '魅惑（角色卡 + 撩人台词）'], ['classic', '经典 GAME OVER']])}
    ${field('AI 最短行动展示（毫秒）', 'minActionDelayMs', { type: 'number' })}
    ${field('自动发下一手（毫秒，0 = 手动）', 'autoNextHandMs', { type: 'number' })}
    ${field('观战每手间隔（毫秒）', 'spectateDelayMs', { type: 'number' })}
    ${modelSelect('快速发言用的模型', 'quickReplyModel', { withProviders: true, providerPath: 'quickReplyProvider' })}
  </div>
  <div class="schecks">
    ${field('淘汰赛：筹码归零即出局', 'eliminateBusted', { type: 'bool' })}
    ${field('现金桌模式下 AI 输光自动补码', 'aiAutoRebuy', { type: 'bool', hint: '（关闭淘汰赛时生效）' })}
    ${field('每局随机换座', 'randomSeats', { type: 'bool' })}
    ${field('轮到我时生成快速发言', 'quickReplies', { type: 'bool' })}
    ${field('明牌模式（显示所有 AI 底牌）', 'revealAllCards', { type: 'bool' })}
    <label class="sf chk"><input type="checkbox" id="sidelineChk" ${draft.sideline?.enabled === false ? '' : 'checked'}> 场外互动（弃牌 / 全下的 AI 会插嘴、被点名会回应）</label>
  </div>
  <h4 class="shead">📶 局域网模式</h4>
  <div class="sgrid">
    ${field('开启局域网模式（同一网络的朋友用浏览器加入）', 'lan.enabled', { type: 'bool' })}
    ${field('房间密码（可选）', 'lan.password', { type: 'password', attrs: 'placeholder="留空 = 不需要密码"' })}
    ${field('朋友每次行动的时限（毫秒，超时自动过牌/弃牌，0 = 不限）', 'lan.turnTimeoutMs', { type: 'number', attrs: 'placeholder="90000"' })}
  </div>
  <p class="snote">开启后服务器会监听局域网地址，朋友打开页面右上角「📶 局域网」里显示的地址即可加入；保存后立即生效。只有房主（在这台电脑上打开页面的人）能改设置、发牌、开新局。</p>
  <p class="snote">盲注按「第一手的小盲/大盲 → 盲注级别」逐级上升（锦标赛结构），当前级别显示在页面顶部。<br>起始筹码、盲注、你的名字以及 AI 数量的改动在<b>新的一局</b>生效；换模型、人设、形象等从下一手起生效（新角色接手原座位的筹码）。</p>`;
}

function artSlot(a, slot, label) {
  const url = art[a.key]?.[slot];
  return `<div class="slot">
    <div class="thumb">${url ? `<img src="${esc(url)}">` : '<span>无</span>'}</div>
    <div class="slabel">${label}</div>
    <div class="sbtns">
      <button type="button" data-up="${slot}">上传</button>
      ${url ? `<button type="button" data-del="${slot}">删除</button>` : ''}
    </div>
  </div>`;
}

function aiCard(a, i) {
  const k = a.key;
  const st = art[k]?.stickers ?? [];
  const job = jobs[k];
  const expanded = open === i;
  return `<div class="aicard" data-i="${i}">
    <div class="aihead">
      ${field('', `ai.${i}.avatar`, { attrs: 'class="emo" maxlength="4" title="没有立绘时的头像"' })}
      ${field('名字', `ai.${i}.name`)}
      ${modelSelect('模型', `ai.${i}.model`, { withProviders: true })}
      ${select('推理', `ai.${i}.reasoning`, [['', '默认'], ['off', '关闭思考'], ['low', 'low'], ['medium', 'medium'], ['high', 'high']])}
      ${field('颜色', `ai.${i}.color`, { type: 'color' })}
      <div class="aibtns">
        <button type="button" data-move="-1" ${i === 0 ? 'disabled' : ''} title="上移">↑</button>
        <button type="button" data-move="1" ${i === draft.ai.length - 1 ? 'disabled' : ''} title="下移">↓</button>
        <button type="button" data-toggle>${expanded ? '收起' : '人设与形象 ▾'}</button>
        ${library.some((c) => c.key === a.key) ? '<button type="button" data-reset title="恢复成默认角色的设置（模型、人设、牌风、生成提示词等）">↺</button>' : ''}
        <button type="button" class="danger" data-remove title="移除这个 AI" ${draft.ai.length <= 1 ? 'disabled' : ''}>✕</button>
      </div>
    </div>
    ${
      expanded
        ? `<div class="aibody">
      <div class="sgrid">
        ${field('称号', `ai.${i}.title`)}
        ${field('美术目录 key', `ai.${i}.key`, { hint: `public/characters/${esc(k)}/`, attrs: 'pattern="[a-z0-9_-]+"' })}
      </div>
      ${field('人设（写进系统提示词，决定说话风格）', `ai.${i}.persona`, { type: 'textarea', attrs: 'rows="4"' })}
      ${styleBlock(i)}
      <div class="arts">
        ${artSlot(a, 'portrait', '立绘')}
        ${artSlot(a, 'win', '胜利')}
        ${artSlot(a, 'lose', '战败')}
        <div class="stickers">
          <div class="slabel">表情包（${st.length}）</div>
          <div class="sgrid2">${st.map((s) => `<div class="stk" title="${esc(s.label)}"><img src="${esc(s.url)}"><button type="button" data-delstk="${esc(s.id)}">×</button><span>${esc(s.label)}</span></div>`).join('') || '<span class="muted">还没有</span>'}</div>
          <div class="sbtns"><button type="button" data-upstk>＋ 上传表情</button></div>
        </div>
      </div>
      <details class="gen">
        <summary>🎨 用图像模型生成</summary>
        ${field('立绘来源图片 URL（下载）', `ai.${i}.art.source`)}
        ${field('或：立绘生成提示词', `ai.${i}.art.prompt`, { type: 'textarea' })}
        ${field('参考图 URL（可选）', `ai.${i}.art.reference`)}
        ${field('胜利姿势描述', `ai.${i}.art.win`, { type: 'textarea', attrs: 'rows="2"' })}
        ${field('战败姿势描述', `ai.${i}.art.lose`, { type: 'textarea', attrs: 'rows="2"' })}
        <div class="sbtns">
          <button type="button" data-gen="portraits">生成 / 下载立绘</button>
          <button type="button" data-gen="poses">生成胜负姿势</button>
          <button type="button" data-gen="stickers">生成表情包</button>
          <label class="chk"><input type="checkbox" data-force> 覆盖已有</label>
        </div>
        ${job ? jobHtml(job) : ''}
        <small>生成前请先保存（生成脚本读取已保存的配置）。每张图约 20–40 秒。</small>
      </details>
    </div>`
        : ''
    }
  </div>`;
}

const jobHtml = (job) =>
  `<div class="job ${esc(job.status)}">${job.status === 'running' ? '<span class="thinking-dots">生成中</span>' : job.status === 'done' ? '✓ 完成' : '✗ 失败'} · ${esc(job.stage)}${job.last ? ` · ${esc(job.last)}` : ''}</div>`;

function aiTab() {
  const inRoster = new Set(draft.ai.map((a) => a.key));
  const free = library.filter((c) => !inRoster.has(c.key));
  const full = draft.ai.length >= maxAi;
  const libBtns = free
    .map((c) => {
      const pic = art[c.key]?.portrait;
      return `<button type="button" class="libadd" data-lib="${esc(c.key)}" ${full ? 'disabled' : ''} title="${esc(c.title ?? '')} · ${esc(c.model)}">${pic ? `<img src="${esc(pic)}" alt="">` : `<span>${esc(c.avatar ?? '🤖')}</span>`}${esc(c.name)}</button>`;
    })
    .join('');
  return `<div class="aitop"><b>${draft.ai.length}</b> 个 AI（最多 ${maxAi}）<button type="button" id="addAi" ${full ? 'disabled' : ''}>＋ 空白角色</button></div>
    ${free.length ? `<div class="libbar"><span class="muted">从默认角色添加：</span>${libBtns}</div>` : library.length ? '<div class="libbar muted">默认角色都已在阵容里。</div>' : ''}
    ${draft.ai.map(aiCard).join('')}`;
}

// Sticker ids may contain characters that would break a dotted data-bind path, so they bind by id + key.
const stickerField = (id, key, attrs = '') =>
  `<label class="sf"><input data-stk="${esc(id)}" data-stkkey="${key}" data-type="text" type="text" value="${esc(draft.stickers?.[id]?.[key])}" ${attrs}></label>`;

function stickerTab() {
  const entries = Object.entries(draft.stickers ?? {});
  return `<p class="snote">这里定义表情的中文名、emoji 和生成提示词。每个角色的实际表情图放在 <code>public/characters/&lt;key&gt;/stickers/&lt;id&gt;.png</code>，AI 只会用它自己有的表情。</p>
    <table class="stable"><tr><th>id（文件名）</th><th>名字</th><th>emoji</th><th>生成提示词（英文效果更好）</th><th></th></tr>
    ${entries
      .map(
        ([id]) => `<tr>
        <td><code>${esc(id)}</code></td>
        <td>${stickerField(id, 'label')}</td>
        <td>${stickerField(id, 'emoji', 'class="emo" maxlength="4"')}</td>
        <td>${stickerField(id, 'prompt')}</td>
        <td><button type="button" class="danger" data-delsticker="${esc(id)}">✕</button></td></tr>`,
      )
      .join('')}
    </table>
    <div class="sbtns"><input id="newStickerId" placeholder="新表情 id，如 wink"><button type="button" id="addSticker">＋ 添加</button></div>`;
}

function llmTab() {
  const demo = draft.llm?.mode === 'demo';
  const provs = Object.entries(draft.llm?.providers ?? {});
  return `<div class="wizbar ${demo ? 'demo' : ''}">
    <div><b>${demo ? '🎭 当前是免 Key 体验模式' : '🔌 已接入大模型'}</b><small>${demo ? '角色按牌风出牌、说预设台词，不调用任何模型。' : `独立提供方：${provs.length ? provs.map(([n, p]) => `${esc(n)}（${esc(p.type ?? 'openai-responses')}）`).join('、') : '无'}`}</small></div>
    <button type="button" id="openWizard" class="gold">🚀 打开接入向导</button>
  </div>
  <p class="snote">向导支持 OpenAI / OpenRouter / Anthropic / DeepSeek / Ollama（本地）/ 其他兼容 OpenAI 的接口，测试连接后自动给每个角色配模型。下面是默认接口（没有指定提供方的角色使用）的手动设置。</p>
  <div class="sgrid">
    ${select('运行模式', 'llm.mode', [['', '接入大模型'], ['demo', '免 Key 体验（不调用模型）']])}
    ${select('默认接口类型', 'llm.type', [['', 'OpenAI Responses（默认）'], ['openai-chat', 'OpenAI Chat Completions'], ['anthropic-messages', 'Anthropic Messages']])}
    ${field('默认接口地址', 'llm.baseUrl', { attrs: 'placeholder="https://api.openai.com/v1"' })}
    ${field('API Key', 'llm.apiKey', { type: 'password', attrs: `placeholder="${hasApiKey ? '已设置，留空不修改' : '留空则用下面的环境变量或 LOCAL_API_KEY'}"` })}
    ${field('或：API Key 环境变量名', 'llm.apiKeyEnv', { attrs: 'placeholder="OPENAI_API_KEY"' })}
    ${field('单次超时（毫秒）', 'llm.timeoutMs', { type: 'number' })}
    ${field('最大输出 token', 'llm.maxOutputTokens', { type: 'number' })}
    ${modelSelect('图像模型（生成立绘 / 表情）', 'imageModel', { kind: 'image' })}
  </div>
  <div class="sbtns"><button type="button" id="testLlm">测试连接 / 刷新模型列表</button> <span id="llmResult" class="muted">${models.length ? `可用模型 ${models.length} 个` : ''}</span></div>`;
}

// ---------------------------------------------------------------- render
const TABS = { game: gameTab, ai: aiTab, stickers: stickerTab, llm: llmTab };
// True while the user is typing in the panel: background refreshes then must not rebuild it (focus would be lost).
function typing() {
  const a = document.activeElement;
  return Boolean(a && $('setBody').contains(a) && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && a.type !== 'checkbox')));
}

function render() {
  const body = $('setBody');
  if (!TABS[tab]) tab = 'game';
  document.querySelectorAll('#setTabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  body.innerHTML = TABS[tab]();
  body.querySelectorAll('[data-bind]').forEach((el) => {
    el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', () => {
      const t = el.dataset.type;
      let v = t === 'bool' ? el.checked : t === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value;
      if (el.dataset.range) v = Number(el.value) / 100; // sliders show 0–100, the style stores 0–1
      set(draft, el.dataset.bind, v);
      if (el.dataset.range) {
        const rv = el.closest('.stslider')?.querySelector('.rval');
        if (rv) rv.textContent = `${el.value}%`;
      }
      if (/^ai\.\d+\.name$/.test(el.dataset.bind)) {
        const i = Number(el.dataset.bind.split('.')[1]);
        if (draft.ai[i]._new) draft.ai[i].key = slug(v, i);
      }
      markDirty();
    });
  });
  body.querySelectorAll('[data-stk]').forEach((el) => {
    el.addEventListener('input', () => {
      const st = draft.stickers[el.dataset.stk];
      if (st) st[el.dataset.stkkey] = el.value;
      markDirty();
    });
  });
  body.querySelectorAll('select[data-bind]').forEach((el) => {
    if (/^ai\.\d+\.style\.preset$/.test(el.dataset.bind)) {
      el.addEventListener('change', () => {
        const base = el.dataset.bind.replace(/\.preset$/, '');
        set(draft, el.dataset.bind, el.value);
        // Clear the numeric overrides: the new preset's defaults take over.
        const obj = get(draft, base);
        for (const k of STYLE_SLIDERS.map(([k]) => k)) delete obj[k];
        obj.sizing = undefined;
        markDirty();
        render();
      });
    }
  });
  body.querySelectorAll('select[data-model]').forEach((el) => {
    el.addEventListener('change', () => {
      let v = el.value;
      if (v === CUSTOM) {
        v = prompt('输入模型 id（接口上的名字）', String(get(draft, el.dataset.model) ?? '')) ?? '';
        v = v.trim();
        if (!v) return render();
      }
      if (el.dataset.provider) {
        const [prov, id] = v.includes('::') ? v.split('::') : [null, v];
        // null (not a missing key) so that saving removes a top-level setting such as quickReplyProvider.
        set(draft, el.dataset.provider, prov && id !== 'demo' ? prov : null);
        v = id;
      }
      set(draft, el.dataset.model, v);
      markDirty();
      render();
    });
  });
  $('sidelineChk')?.addEventListener('change', (e) => {
    draft.sideline = { ...(draft.sideline ?? {}), enabled: e.target.checked };
    markDirty();
  });
  $('blindLevelsText')?.addEventListener('input', (e) => {
    const levels = e.target.value
      .split(/[,，\s]+/)
      .map((x) => x.split('/').map(Number))
      .filter(([s, b]) => s > 0 && b > 0);
    // null (not a missing key) tells the server to drop custom levels and generate them again.
    draft.blindLevels = levels.length ? levels : null;
    markDirty();
  });
  bindActions(body);
}

function bindActions(body) {
  body.querySelectorAll('.aicard').forEach((card) => {
    const i = Number(card.dataset.i);
    const a = draft.ai[i];
    card.querySelector('[data-toggle]')?.addEventListener('click', () => {
      open = open === i ? null : i;
      render();
    });
    card.querySelectorAll('[data-move]').forEach((b) =>
      b.addEventListener('click', () => {
        const j = i + Number(b.dataset.move);
        [draft.ai[i], draft.ai[j]] = [draft.ai[j], draft.ai[i]];
        // The expanded card follows its AI.
        if (open === i) open = j;
        else if (open === j) open = i;
        markDirty();
        render();
      }),
    );
    card.querySelector('[data-reset]')?.addEventListener('click', () => {
      const def = library.find((c) => c.key === a.key);
      if (!def || !confirm(`把 ${a.name} 恢复成默认设置？（模型、人设、牌风等会被覆盖）`)) return;
      draft.ai[i] = { ...structuredClone(def), art: structuredClone(def.art ?? {}), style: structuredClone(def.style ?? { preset: 'balanced' }) };
      markDirty();
      render();
    });
    card.querySelector('[data-remove]')?.addEventListener('click', () => {
      if (!confirm(`移除 ${a.name}？（美术文件不会删除）`)) return;
      draft.ai.splice(i, 1);
      open = null;
      markDirty();
      render();
    });
    // Art lives under the AI's key, which is only fixed once a new AI has been saved.
    const saved = () => (a._new ? (status('先保存这个新角色，再上传或生成图片', true), false) : true);
    card.querySelectorAll('[data-up]').forEach((b) => b.addEventListener('click', () => saved() && pickAndUpload(a.key, b.dataset.up)));
    card.querySelectorAll('[data-del]').forEach((b) =>
      b.addEventListener('click', async () => {
        if (!confirm('删除这张图？')) return;
        await artOp('/api/art/delete', { key: a.key, slot: b.dataset.del });
      }),
    );
    card.querySelectorAll('[data-delstk]').forEach((b) =>
      b.addEventListener('click', async () => {
        if (!confirm(`删除表情 ${b.dataset.delstk}？`)) return;
        await artOp('/api/art/delete', { key: a.key, slot: 'sticker', id: b.dataset.delstk });
      }),
    );
    card.querySelector('[data-upstk]')?.addEventListener('click', () => {
      if (!saved()) return;
      const ids = Object.keys(draft.stickers ?? {});
      const id = prompt(`表情 id（文件名，可用中文）。已定义：${ids.join('、') || '无'}`, ids.find((x) => !(art[a.key]?.stickers ?? []).some((s) => s.id === x)) ?? '')?.trim();
      if (!id) return;
      if (!STICKER_ID_RE.test(id)) return status('表情 id 不能包含 \\ / : * ? " < > | . 或空白，最长 40 个字', true);
      pickAndUpload(a.key, 'sticker', id);
    });
    card.querySelectorAll('[data-gen]').forEach((b) =>
      b.addEventListener('click', async () => {
        if (!saved()) return;
        const force = card.querySelector('[data-force]')?.checked;
        const r = await api('/api/art/generate', { key: a.key, stage: b.dataset.gen, force });
        if (!r.ok) return status(r.error, true);
        jobs[a.key] = { id: r.job, stage: b.dataset.gen, status: 'running' };
        render();
        pollJobs();
      }),
    );
  });
  body.querySelectorAll('[data-lib]').forEach((b) =>
    b.addEventListener('click', () => {
      const def = library.find((c) => c.key === b.dataset.lib);
      if (!def || draft.ai.length >= maxAi) return;
      if (def.provider && !draft.llm?.providers?.[def.provider]) return status(`${def.name} 需要模型提供方「${def.provider}」，先在「模型接口」里配置`, true);
      draft.ai.push({ ...structuredClone(def), art: structuredClone(def.art ?? {}), style: structuredClone(def.style ?? { preset: 'balanced' }) });
      open = draft.ai.length - 1;
      markDirty();
      render();
    }),
  );
  $('addAi')?.addEventListener('click', () => {
    const i = draft.ai.length;
    draft.ai.push({ _new: true, key: `ai${i + 1}`, name: `AI ${i + 1}`, model: models[0] ?? '', avatar: '🤖', color: '#58a6ff', title: '', persona: '成年人，……', art: {}, style: { preset: 'balanced' } });
    open = i;
    markDirty();
    render();
  });
  body.querySelectorAll('[data-delsticker]').forEach((b) =>
    b.addEventListener('click', () => {
      delete draft.stickers[b.dataset.delsticker];
      markDirty();
      render();
    }),
  );
  $('addSticker')?.addEventListener('click', () => {
    const id = $('newStickerId').value.trim();
    if (!id) return;
    if (!STICKER_ID_RE.test(id) || id === '__proto__') return status('表情 id 不能包含 \\ / : * ? " < > | . 或空白，最长 40 个字', true);
    if (Object.hasOwn(draft.stickers ?? {}, id)) return status(`已经有表情 ${id} 了`, true);
    draft.stickers ??= {};
    draft.stickers[id] = { label: id, emoji: '', prompt: '' };
    markDirty();
    render();
  });
  $('testLlm')?.addEventListener('click', async () => {
    $('llmResult').textContent = '连接中…';
    const r = await loadModels();
    $('llmResult').textContent = r.ok ? `可用模型 ${models.length} 个（对话模型 ${models.filter(isChatModel).length} 个，图像模型 ${models.filter(isImageModel).length} 个）` : `失败：${r.error}`;
    if (r.ok) render();
  });
  $('openWizard')?.addEventListener('click', () => {
    if (dirty && !confirm('有未保存的修改，打开向导会放弃这些修改。继续吗？')) return;
    close();
    models = [];
    providerModels = {};
    openSetup({ onDone: () => location.reload() });
  });
}

// Generation jobs: refresh only the status lines while the user is typing; rebuild the tab otherwise.
let polling = null;
function pollJobs() {
  if (polling) return;
  polling = setInterval(async () => {
    const r = await api('/api/art/jobs');
    let running = false;
    for (const j of r.jobs ?? []) {
      const mine = jobs[j.key];
      if (!mine || mine.id !== j.id) continue;
      mine.status = j.status;
      mine.last = j.log.at(-1);
      if (j.status === 'running') running = true;
    }
    if (!running) {
      clearInterval(polling);
      polling = null;
      await refreshArt();
    }
    if (tab !== 'ai' || $('settingsModal').classList.contains('hidden')) return;
    if (!typing()) return render();
    for (const [key, job] of Object.entries(jobs)) {
      const i = draft.ai.findIndex((a) => a.key === key);
      document.querySelector(`#setBody .aicard[data-i="${i}"] .job`)?.replaceWith(Object.assign(document.createElement('template'), { innerHTML: jobHtml(job) }).content);
    }
  }, 2000);
}

async function refreshArt() {
  const r = await api('/api/config');
  if (r.ok) art = r.art;
}

async function artOp(url, body) {
  const r = await api(url, body);
  if (!r.ok) return status(r.error, true);
  art = r.art;
  render();
}

function pickAndUpload(key, slot, id) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/png,image/jpeg,image/webp,image/gif';
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    status('上传中…');
    const q = new URLSearchParams({ key, slot, ...(id ? { id } : {}) });
    const r = await fetch(`/api/art/upload?${q}`, { method: 'POST', headers: { 'content-type': file.type }, body: file })
      .then((x) => x.json())
      .catch((e) => ({ ok: false, error: String(e?.message ?? e) }));
    if (!r.ok) return status(r.error, true);
    art = r.art;
    status('已上传');
    render();
  };
  input.click();
}

async function loadModels() {
  const r = await api('/api/models');
  if (r.ok) {
    models = r.models;
    providerModels = r.providers ?? {};
  }
  return r;
}

async function save(andNewGame) {
  const payload = structuredClone(draft);
  // Blank choices on the 模型接口 tab mean "not set".
  for (const k of ['mode', 'type', 'apiKeyEnv']) if (payload.llm && payload.llm[k] === '') payload.llm[k] = null;
  for (const a of payload.ai) delete a._new;
  status('保存中…');
  const r = await api('/api/config', { config: payload });
  if (!r.ok) return status(r.error, true);
  for (const a of draft.ai) delete a._new;
  dirty = false;
  await refreshArt();
  if (andNewGame) {
    await api('/api/new-game', {});
    await api('/api/next', {});
    close();
    return;
  }
  status(r.needsNewGame ? '已保存。起始筹码、盲注、你的名字和 AI 数量的改动要在新的一局生效。' : '已保存，从下一手起生效。');
  render();
}

function close() {
  $('settingsModal').classList.add('hidden');
}
function closeAsked() {
  if (dirty && !confirm('有未保存的修改，确定关闭吗？（修改会丢失）')) return;
  close();
}

export async function openSettings(startTab, openIndex) {
  if (startTab) tab = TABS[startTab] ? startTab : 'game';
  if (openIndex != null && openIndex !== '') open = Number(openIndex);
  const r = await api('/api/config');
  if (!r.ok) return alert(r.error ?? '读取配置失败');
  draft = r.config;
  draft.stickers ??= {};
  for (const a of draft.ai) {
    a.art ??= {};
    a.style ??= { preset: 'balanced' };
  }
  art = r.art;
  hasApiKey = r.hasApiKey;
  maxAi = r.maxAi;
  library = r.library ?? [];
  dirty = false;
  $('settingsModal').classList.remove('hidden');
  status(r.file === 'config.example.json' ? '当前使用默认配置，保存后会写入 config.json' : '');
  render();
  if (!models.length)
    loadModels().then(() => {
      if (!typing()) render();
    });
}

export function initSettings() {
  $('setTabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    tab = b.dataset.tab;
    render();
  });
  $('setCancel').onclick = closeAsked;
  $('setSave').onclick = () => save(false);
  $('setSaveNew').onclick = () => {
    if (confirm('保存并重新开始？当前牌局会结束，所有人筹码重置。')) save(true);
  };
  // Close on a click that starts and ends on the backdrop (not a text selection dragged out of the panel).
  let downOnBackdrop = false;
  $('settingsModal').addEventListener('mousedown', (e) => (downOnBackdrop = e.target.id === 'settingsModal'));
  $('settingsModal').addEventListener('click', (e) => {
    if (downOnBackdrop && e.target.id === 'settingsModal') closeAsked();
  });
}
