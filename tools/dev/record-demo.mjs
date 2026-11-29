// Records the README demo: start page hover → 开始游戏 → one (rigged) hand with real model talk, your raise,
// a showdown → the multi K.O. scene → the stats panel. Frames come from Page.startScreencast.
// usage: node tools/dev/record-demo.mjs <baseUrl> <outDir>
// The server should be started with tools/dev/rig-deck.mjs and a seeded data/table.json (see tools/dev/DEMO.md).
import fs from 'node:fs';
import path from 'node:path';
import { FAKE_CURSOR, launch, sleep } from './cdp.mjs';

const base = process.argv[2] ?? 'http://127.0.0.1:3099';
const out = process.argv[3] ?? path.join(process.env.TEMP, 'holdem-demo', 'rec');
const W = 1600;
const H = 900;
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'frames'), { recursive: true });
fs.mkdirSync(path.join(out, 'shots'), { recursive: true });

const state = () => fetch(`${base}/state`).then((r) => r.json());
const t0 = Date.now();
const markers = [];
const mark = (kind, label = '') => {
  markers.push({ t: (Date.now() - t0) / 1000, kind, label });
  console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${kind} ${label}`);
};

const b = await launch({ url: base, width: W, height: H });
await b.cmd('Page.enable');
await b.cmd('Runtime.enable');
await b.cmd('Page.addScriptToEvaluateOnNewDocument', { source: FAKE_CURSOR });
const frames = [];
let n = 0;
b.on('Page.screencastFrame', (p) => {
  const file = `f${String(n++).padStart(5, '0')}.jpg`;
  fs.writeFileSync(path.join(out, 'frames', file), Buffer.from(p.data, 'base64'));
  frames.push({ file, t: (Date.now() - t0) / 1000 });
  b.cmd('Page.screencastFrameAck', { sessionId: p.sessionId });
});
await sleep(2500);
await b.evaluate(FAKE_CURSOR);
await b.cmd('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
// Keep frames coming while nothing moves (the screencast only sends changed frames): a 1px ticking pixel.
await b.evaluate(`(() => { const d = document.createElement('div'); Object.assign(d.style, { position: 'fixed', right: 0, bottom: 0, width: '1px', height: '1px', zIndex: 2147483647, pointerEvents: 'none' }); document.documentElement.appendChild(d); let k = 0; setInterval(() => { d.style.background = (k++ % 2) ? 'rgba(0,0,0,.02)' : 'rgba(0,0,0,.03)'; }, 80); })()`);
await b.move(W * 0.5, H * 0.75, 10);
mark('start');
await sleep(1200);

// ---- start page: hover a few characters
const spriteAt = (seat, fy = 0.4) => b.rect(`#stage .sprite[data-seat="${seat}"]`, 0.5, fy);
for (const [seat, fy] of [[1, 0.42], [3, 0.4], [6, 0.42]]) {
  const r = await spriteAt(seat, fy);
  if (!r) continue;
  await b.move(r.x, r.y, 650);
  mark('hover', `seat ${seat}`);
  await sleep(1700);
  if (seat === 3) await b.screenshot(path.join(out, 'shots', 'start-hover.png'));
}
const go = await b.rect('#startGo');
await b.move(go.x, go.y, 700);
await sleep(350);
await b.click();
mark('go');

// ---- the hand
let s = await state();
let sig = '';
let raised = false;
let lastShot = 0;
for (const until = Date.now() + 8 * 60_000; Date.now() < until; ) {
  s = await state();
  const now = JSON.stringify([s.status, s.log?.length, s.board?.length, s.legal?.turnId, Array.isArray(s.quickReplies)]);
  if (now !== sig) {
    sig = now;
    mark('event', `${s.status} log=${s.log?.length} board=${s.board?.length}${s.legal ? ' myTurn' : ''}`);
  }
  if (s.status !== 'playing') break;
  if (s.legal && !raised) {
    // wait for the quick replies (≤ 12 s), say one, then raise to the pot through the UI
    for (let i = 0; i < 48 && !Array.isArray((await state()).quickReplies); i++) await sleep(250);
    mark('event', 'quick');
    await sleep(1400);
    const q = (await b.rect('#quick .qr-taunt')) ?? (await b.rect('#quick .qr'));
    if (q) {
      await b.click(q.x, q.y, 600);
      mark('event', 'say');
      await sleep(1300);
    }
    await b.screenshot(path.join(out, 'shots', 'table-turn.png'));
    const pot = (await b.rect('#controls [data-p]:nth-child(4)')) ?? (await b.rect('#controls [data-p]'));
    if (pot) {
      await b.click(pot.x, pot.y, 600);
      await sleep(500);
    }
    const r = await b.rect('#controls [data-a="raise"]');
    await b.click(r.x, r.y, 500);
    raised = true;
    mark('event', 'raise');
  }
  if (Date.now() - lastShot > 4000 && s.log?.some((e) => e.say)) {
    lastShot = Date.now();
    await b.screenshot(path.join(out, 'shots', `table-${String(s.log.length).padStart(2, '0')}.png`));
  }
  await sleep(200);
}

// ---- showdown on the table (overlay hidden for a moment), then the K.O. scene once the lines are in
await b.evaluate(`(() => { const st = document.createElement('style'); st.id = '__hideOver'; st.textContent = '#over{visibility:hidden!important}'; document.head.appendChild(st); })()`);
mark('showdown');
await b.move(W * 0.62, H * 0.82, 600);
await sleep(3200);
await b.screenshot(path.join(out, 'shots', 'showdown.png'));
mark('cut', 'waiting for K.O. lines');
for (let i = 0; i < 240; i++) {
  s = await state();
  if (!s.knockouts?.length || s.knockouts.every((k) => k.line)) break;
  await sleep(250);
}
await sleep(600);
await b.evaluate(`document.getElementById('__hideOver')?.remove()`);
mark('ko', `${s.knockouts?.length ?? 0} knockouts`);
await sleep(2600);
await b.screenshot(path.join(out, 'shots', 'ko.png'));
const kos = await b.evaluate(`[...document.querySelectorAll('#koStage .sprite')].map((el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.45 }; })`);
for (const k of (kos ?? []).slice(0, 2)) {
  await b.move(k.x, k.y, 650);
  await sleep(1800);
}
if (kos?.length) await b.screenshot(path.join(out, 'shots', 'ko-hover.png'));

// ---- stats panel
const close = await b.rect('#overClose');
if (close) {
  await b.click(close.x, close.y, 600);
  await sleep(700);
}
const st = await b.rect('#statsBtn');
await b.click(st.x, st.y, 700);
mark('stats');
await sleep(800);
await b.move(W * 0.5, H * 0.55, 600);
await sleep(2600);
await b.screenshot(path.join(out, 'shots', 'stats.png'));
mark('end');
await b.cmd('Page.stopScreencast');
await sleep(300);
fs.writeFileSync(path.join(out, 'timeline.json'), JSON.stringify({ frames, markers }, null, 1));
s = await state();
fs.writeFileSync(path.join(out, 'state.json'), JSON.stringify(s, null, 1));
console.log('frames', frames.length, 'log:');
for (const e of s.log ?? []) console.log(`  [${e.street}] ${s.players[e.seat].name}: ${e.text}${e.say ? ` 「${e.say}」` : ''}${e.emote ? ` [${e.emote}]` : ''}`);
for (const k of s.knockouts ?? []) console.log(`  KO ${s.players[k.seat].name}: ${k.line}`);
b.close();
process.exit(0);
