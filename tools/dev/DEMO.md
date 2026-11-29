# Re-making the README media

Everything runs against a throw-away server on port 3099; the real `config.json` and `data/` are never touched.

1. **Temp config** — copy `config.json` to `%TEMP%\holdem-demo\config.json` with: characters with `provider: "deepseek"` removed,
   `slack.enabled: false`, `lan: {enabled: false}`, `minActionDelayMs: 900`, `autoNextHandMs: 0`, `randomSeats: false`, `port: 3099`.
2. **Seed snapshot** — `%TEMP%\holdem-demo\data\table.json` (UTF-8 without BOM): `gameId`, `handNo: 0`, `button: 0`, and `players`
   in config order (`human`, `ai1` … `ai7`) with `stack`, `buyIns: 1`, `handsWon: 0`, `handsPlayed: 0`. Used for the demo:
   you 1500, Opus 1200, Sonnet 50, Haiku 40, GPT Sol 1100, GPT Terra 1000, Grok 60, Astra 1050 (three short stacks in the blinds and UTG+2).
   `handNo: 0` keeps the start page up; the short stacks make a 3-player K.O. in hand 1.
3. **Stacked deck** — `HOLDEM_RIG` (see `rig-deck.mjs`) for hand 1:
   `{"button":0,"seats":8,"holes":{"0":["Ac","Ah"],"1":["7d","2c"],"2":["Kh","Qd"],"3":["As","7h"],"4":["9c","3d"],"5":["5d","3c"],"6":["9h","9s"],"7":["Ts","6h"]},"board":["8c","4d","Js","2h","Kc"]}`
4. **Server** (from a clean `git archive HEAD` copy if the working tree is mid-edit):
   `HOLDEM_CONFIG=… HOLDEM_DATA=…\data HOLDEM_PORT=3099 HOLDEM_RIG=… node --import ./tools/dev/rig-deck.mjs src/server.js`
5. **Record** — `node tools/dev/record-demo.mjs http://127.0.0.1:3099 %TEMP%\holdem-demo\rec` (headless Edge over CDP, screencast
   frames + markers, plus PNG screenshots in `rec\shots`). The AIs talk for real; the session is one hand (~16 model calls).
6. **Encode** — `FFMPEG=…\ffmpeg.exe GIF_FPS=12 GIF_W=960 DITHER=bayer:bayer_scale=3 SPEEDS={"start":1.8,"ko":2.2} CRF=20
   node tools/dev/make-demo.mjs %TEMP%\holdem-demo\rec docs` → `docs/demo.mp4` (1600×900 H.264) and `docs/demo.gif` (960×540, palettegen/paletteuse).
7. **Settings shot** — restart the server (no rig needed), `node tools/dev/shot-settings.mjs http://127.0.0.1:3099 docs/settings-style.png`.
8. **Social preview** — `msedge --headless=new --disable-gpu --hide-scrollbars --window-size=1280,640 --screenshot=<out.png> file:///…/tools/dev/social-preview.html`,
   then quantise below GitHub's 1 MB limit: `ffmpeg -i out.png -vf "split[a][b];[a]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=sierra2_4a" docs/social-preview.png`.
