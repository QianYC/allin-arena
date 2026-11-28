// Plays N hands with only AIs (the host always folds) and prints each character's real VPIP / PFR / aggression,
// to check that the playing styles actually differ. usage: node tools/dev/style-sim.mjs [hands]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Game } from '../../src/game.js';
const cfg = JSON.parse(fs.readFileSync('config.json', 'utf8'));
Object.assign(cfg, { minActionDelayMs: 0, quickReplies: false, autoNextHandMs: 0, startingStack: 4000, handsPerLevel: 0, sideline: { enabled: false } });
delete cfg.slack;
cfg.ai = cfg.ai.filter((a) => !a.provider);
const N = Number(process.argv[2] ?? 12);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stylesim-'));
const g = new Game(cfg, { log: () => {}, dataDir: dir, publicDir: 'public' });
g.on('humanTurn', ({ legal, turnId }) => setImmediate(() => g.act(legal.canCheck ? 'check' : 'fold', 0, 't', turnId)));
const t0 = Date.now();
for (let i = 0; i < N && g.status !== 'gameOver'; i++) {
  const r = g.nextHand('t');
  if (!r.ok) break;
  await g.running;
  console.log(`hand ${g.table.handNo} done ${Math.round((Date.now() - t0) / 1000)}s`);
}
const st = g.playerStats(-1);
const rows = g.table.players.filter((p) => p.kind === 'ai').map((p) => ({ name: p.name, style: p.style?.preset, ...st[p.seat], fallbacks: g.stats[p.id]?.fallbacks ?? 0, tilt: Number((p.tilt ?? 0).toFixed(2)) }));
rows.sort((a, b) => b.vpip - a.vpip);
console.log('\nname            style      hands vpip pfr  AF   wtsd fallbacks tilt');
for (const r of rows) console.log(`${r.name.padEnd(15)} ${String(r.style).padEnd(10)} ${String(r.hands).padStart(5)} ${String(r.vpip).padStart(3)}% ${String(r.pfr).padStart(3)}% ${String(r.aggression).padStart(4)} ${String(r.wtsd).padStart(3)}% ${String(r.fallbacks).padStart(5)} ${r.tilt}`);
process.exit(0);
