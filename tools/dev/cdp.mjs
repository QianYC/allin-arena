// Minimal Chrome DevTools Protocol driver for headless Edge/Chrome (Node ≥ 22: global fetch + WebSocket).
import fs from 'node:fs';
import { spawn } from 'node:child_process';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BROWSERS = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
];

export async function launch({ url, width = 1600, height = 900, port = 9334, profile = `${process.env.TEMP}/edge-cdp-demo` } = {}) {
  const exe = BROWSERS.find((p) => fs.existsSync(p));
  const proc = spawn(exe, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--no-first-run', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${width},${height}`, 'about:blank'], { stdio: 'ignore' });
  let target;
  for (let i = 0; i < 60 && !target; i++) {
    await sleep(250);
    try {
      target = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' }).then((r) => r.json());
    } catch {}
  }
  if (!target) throw new Error('browser did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const pending = new Map();
  const handlers = new Map();
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) {
      pending.get(d.id)(d.error ? Promise.reject(new Error(JSON.stringify(d.error))) : d.result);
      pending.delete(d.id);
    } else if (d.method) for (const h of handlers.get(d.method) ?? []) h(d.params);
  });
  const cmd = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const on = (method, h) => handlers.set(method, [...(handlers.get(method) ?? []), h]);
  await cmd('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const evaluate = async (expression) => {
    const r = await cmd('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    return r?.result?.value;
  };
  let mouse = { x: width / 2, y: height / 2 };
  const move = async (x, y, ms = 450) => {
    const from = { ...mouse };
    const steps = Math.max(1, Math.round(ms / 25));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      mouse = { x: from.x + (x - from.x) * e, y: from.y + (y - from.y) * e };
      await cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: mouse.x, y: mouse.y });
      await sleep(25);
    }
  };
  const click = async (x, y, ms) => {
    if (x != null) await move(x, y, ms);
    await cmd('Input.dispatchMouseEvent', { type: 'mousePressed', x: mouse.x, y: mouse.y, button: 'left', clickCount: 1 });
    await sleep(90);
    await cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x: mouse.x, y: mouse.y, button: 'left', clickCount: 1 });
  };
  // Centre of the first element matching the selector (fx/fy: fraction of its box), or null.
  const rect = (sel, fx = 0.5, fy = 0.5) =>
    evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); if (!r.width) return null; return { x: r.left + r.width * ${fx}, y: r.top + r.height * ${fy}, w: r.width, h: r.height }; })()`);
  const screenshot = async (file, opts = {}) => {
    const shot = await cmd('Page.captureScreenshot', { format: file.endsWith('.jpg') ? 'jpeg' : 'png', quality: file.endsWith('.jpg') ? 90 : undefined, ...opts });
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
  };
  const close = () => {
    try { ws.close(); } catch {}
    try { proc.kill(); } catch {}
  };
  return { cmd, on, evaluate, move, click, rect, screenshot, close, proc, get mouse() { return mouse; } };
}

// A drawn mouse pointer (headless screenshots have none) that follows real mouse events, with a click ripple.
export const FAKE_CURSOR = `(() => {
  if (document.getElementById('__cur')) return;
  const c = document.createElement('div');
  c.id = '__cur';
  c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M3 2 L3 19 L7.5 15 L10.5 22 L13.5 20.7 L10.6 14 L17 14 Z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  Object.assign(c.style, { position: 'fixed', left: '-50px', top: '-50px', zIndex: 2147483647, pointerEvents: 'none', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.5))' });
  document.documentElement.appendChild(c);
  addEventListener('mousemove', (e) => { c.style.left = (e.clientX - 3) + 'px'; c.style.top = (e.clientY - 2) + 'px'; }, true);
  addEventListener('mousedown', (e) => {
    const r = document.createElement('div');
    Object.assign(r.style, { position: 'fixed', left: (e.clientX - 22) + 'px', top: (e.clientY - 22) + 'px', width: '44px', height: '44px', borderRadius: '50%', border: '3px solid rgba(255,215,100,.95)', zIndex: 2147483646, pointerEvents: 'none', transition: 'transform .45s ease-out, opacity .45s ease-out' });
    document.documentElement.appendChild(r);
    requestAnimationFrame(() => { r.style.transform = 'scale(1.8)'; r.style.opacity = '0'; });
    setTimeout(() => r.remove(), 600);
  }, true);
})()`;
