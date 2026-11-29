// Screenshot of ⚙ 设置 → AI 角色 with the 🎲 牌风 block of the first character in view (read-only: nothing is saved).
// usage: node tools/dev/shot-settings.mjs <baseUrl> <out.png>
import { launch, sleep } from './cdp.mjs';

const [base = 'http://127.0.0.1:3099', out = 'settings-style.png'] = process.argv.slice(2);
const b = await launch({ url: base, width: 1600, height: 900 });
await sleep(3000);
await b.evaluate(`document.getElementById('settingsBtn').click()`);
await sleep(1200);
await b.evaluate(`document.querySelector('#setTabs [data-tab="ai"]').click()`);
await sleep(1500);
// expand one character (the 6th row: Grok in the demo config)
await b.evaluate(`[...document.querySelectorAll('#setBody button')].filter((x) => x.textContent.includes('人设与形象'))[${process.env.ROW ?? 5}]?.click()`);
await sleep(1200);
const r = await b.evaluate(`(() => {
  const s = [...document.querySelectorAll('#setBody details.gen summary')].find((x) => x.textContent.includes('牌风'));
  if (!s) return 'none';
  const d = s.parentElement;
  d.open = true;
  const body = document.getElementById('setBody');
  body.scrollTop += d.getBoundingClientRect().top - body.getBoundingClientRect().top - 260;
  return Math.round(d.getBoundingClientRect().height);
})()`);
console.log('style block height', r);
await sleep(800);
await b.screenshot(out);
b.close();
process.exit(0);
