// Turns a recording from record-demo.mjs into docs/demo.mp4 and docs/demo.gif: speeds the scenes up, squeezes the
// waits while the AIs think (each event keeps KEEP seconds at 1×, the rest of the gap plays at IDLE×) and cuts the
// wait for the K.O. lines. Needs ffmpeg (FFMPEG env var or on PATH).
// usage: node tools/dev/make-demo.mjs <recDir> <outDir>
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const rec = process.argv[2];
const outDir = process.argv[3] ?? 'docs';
const ffmpeg = process.env.FFMPEG ?? 'ffmpeg';
const { frames, markers } = JSON.parse(fs.readFileSync(path.join(rec, 'timeline.json'), 'utf8'));
const at = (kind, label) => markers.find((m) => m.kind === kind && (label == null || m.label.includes(label)))?.t;
const KEEP = Number(process.env.KEEP ?? 0.75);
const IDLE = Number(process.env.IDLE ?? 10);
const S = { start: 1.7, me: 1.6, showdown: 1.5, ko: 2, stats: 1.5, ...JSON.parse(process.env.SPEEDS ?? '{}') };

// [from, to, speed] pieces of the input timeline, in order; anything not covered is cut.
const segs = [];
const tStart = at('start') + 0.6;
const tGo = at('go') + 0.4;
segs.push([tStart, tGo, S.start]);
const tQuick = at('event', 'quick');
const tRaise = at('event', 'raise') + 0.3;
const tShow = at('showdown');
const events = markers.filter((m) => m.kind === 'event' && m.t >= tGo && m.t <= tShow).map((m) => m.t);
const squeeze = (a, b) => {
  const pts = [a, ...events.filter((t) => t > a && t < b), b];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x, y] = [pts[i], pts[i + 1]];
    if (y - x <= KEEP) segs.push([x, y, 1]);
    else segs.push([x, x + KEEP, 1], [x + KEEP, y, IDLE]);
  }
};
squeeze(tGo, tQuick);
segs.push([tQuick, tRaise, S.me]);
squeeze(tRaise, tShow);
segs.push([tShow, at('cut'), S.showdown]);
segs.push([at('ko'), at('stats'), S.ko]);
segs.push([at('stats'), at('end'), S.stats]);

const fps = Number(process.env.FPS ?? 24);
const total = segs.reduce((a, [x, y, s]) => a + (y - x) / s, 0);
console.log(`output ${total.toFixed(1)} s from ${segs.length} pieces`);
// Output frame k → input time → latest captured frame at or before it.
const list = [];
let fi = 0;
let segI = 0;
let segOut = 0;
for (let k = 0; k < Math.round(total * fps); k++) {
  const t = k / fps;
  while (segI < segs.length - 1 && t >= segOut + (segs[segI][1] - segs[segI][0]) / segs[segI][2]) {
    segOut += (segs[segI][1] - segs[segI][0]) / segs[segI][2];
    segI++;
  }
  const [x, , s] = segs[segI];
  const tin = x + (t - segOut) * s;
  while (fi < frames.length - 1 && frames[fi + 1].t <= tin) fi++;
  if (fi > 0 && frames[fi].t > tin) fi--;
  const f = frames[fi].file;
  if (list.length && list.at(-1).f === f) list.at(-1).n++;
  else list.push({ f, n: 1 });
}
const concat = path.join(rec, 'concat.txt');
const fdir = path.join(rec, 'frames').replace(/\\/g, '/');
fs.writeFileSync(concat, `ffconcat version 1.0\n${list.map((x) => `file '${fdir}/${x.f}'\nduration ${(x.n / fps).toFixed(5)}`).join('\n')}\nfile '${fdir}/${list.at(-1).f}'\n`);

const run = (args) => execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
const mp4 = path.join(outDir, 'demo.mp4');
const gif = path.join(outDir, 'demo.gif');
const gifW = Number(process.env.GIF_W ?? 960);
const gifFps = Number(process.env.GIF_FPS ?? 12);
run(['-f', 'concat', '-safe', '0', '-i', concat, '-vf', `fps=${fps},format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', process.env.CRF ?? '21', '-movflags', '+faststart', mp4]);
const pal = path.join(rec, 'palette.png');
const base = `fps=${gifFps},scale=${gifW}:-1:flags=lanczos`;
run(['-i', mp4, '-vf', `${base},palettegen=max_colors=256:stats_mode=diff`, pal]);
run(['-i', mp4, '-i', pal, '-lavfi', `${base}[x];[x][1:v]paletteuse=dither=${process.env.DITHER ?? 'sierra2_4a'}:diff_mode=rectangle`, gif]);
for (const f of [mp4, gif]) console.log(f, (fs.statSync(f).size / 1e6).toFixed(2), 'MB');
