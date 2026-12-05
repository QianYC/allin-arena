# 🃏 All-in Arena — Texas Hold'em vs a table of LLMs

**English** · [中文](README.zh-CN.md)

> You take one seat at a No-Limit Hold'em table; every other seat is an **LLM playing a character**. They compute pot odds, bluff, slow-play, trash-talk you, throw stickers, heckle from the rail after folding — and each one plays her **own poker style**. Bring your own API key (OpenAI, OpenRouter, Anthropic, DeepSeek …), run **local models with Ollama**, or try it with **no key at all**.

![demo](docs/demo.gif)

<sub>30-second demo · [higher-quality MP4](docs/demo.mp4)</sub>

| Start page: hover a character for her persona & style | Several characters busted in one hand |
|---|---|
| ![start](docs/start.jpg) | ![knock-out](docs/knockout-scene.jpg) |
| **Mid-hand: speech bubbles, stickers, quick replies** | **Per-character stats: tokens, VPIP / PFR / aggression** |
| ![table](docs/table-hand.png) | ![stats](docs/stats.png) |

## 🏆 Which LLM is the best poker player?

There is a built-in **arena**: AI-only headless games with the real game code, then a leaderboard (bb/100 with confidence interval, VPIP, PFR, aggression, WTSD, bluff rate / success / caught, tokens & cost). Latest run (7 models · 150 hands · raw models, no style coaching): **[arena/LEADERBOARD.md](arena/LEADERBOARD.md)** — or open `/arena.html` in the game (🏆).

![arena leaderboard](arena/leaderboard.png)

First findings: only the extremes are statistically clear after 150 hands (GPT-6.2 Astra on top, Claude Haiku far behind — it plays 53% of hands but raises 8%); LLMs almost never bluff without a style (8 turn/river bluffs in 1,841 decisions); token cost does not track skill.

```bash
npm run arena -- --hands 150 --mode cash --style off --tools off   # raw models, cheap prompt-only mode
npm run arena -- report                                            # rebuild the leaderboard from a run
```

## ✨ Features

- **A table of LLM characters** — up to 9 AI seats, any models, any personas. The same model can play several characters (each decision is an independent request).
- **Distinct poker styles** — tight-aggressive, trapper, calling station, big-pot bully, balanced, mystic (mixed strategy), maniac, nit, loose-aggressive shover, and an exploitative reader that adapts to each opponent's stats (no bluffs into calling stations, steals from nits, traps maniacs). Each style is a set of numbers (VPIP range, raise share, aggression, bluff / c-bet / slow-play frequency, call-down tendency, risk, bet sizing). Every decision gets style-based coaching with hand strength, pot odds and **a random number**, so bluffs and slow-plays actually happen *sometimes*. Characters **tilt** after big losses and switch to push/fold when short.
- **Tools for the models** — they look the table up themselves with function calling: `get_latest_round()`, `get_history_rounds(n)`, `get_player_stats()` (opponents' VPIP / PFR / aggression / WTSD). They only ever see what they could see at a real table.
- **Table talk** — say a line, send a sticker, both, or stay silent; they react to what you say, hold grudges across hands, and **heckle from the rail** after folding. You get 5 generated quick replies each turn (bluff / honest / provoke / back down / flirt) or type your own.
- **Tournament** — rising blinds, eliminations with K.O. scenes (everyone busted in a hand appears together in the casino room with her parting line), spectate after you bust, champion screen.
- **Start page scene** — the cast seated around the table with a dealer; hover = outline + persona.
- **Settings UI** — rules, roster, models, personas, art upload / generation, styles (preset + sliders), providers; removed default characters can be added back with one click.
- **Stats** — per character: tokens (input / output / reasoning / cached), model calls, tool calls, think time, fallbacks, actions, real VPIP / PFR / aggression / WTSD.
- **LAN multiplayer** — friends on the same network join from their browsers. **Slack** play is optional.
- Procedural lounge-jazz BGM, hand history (`data/hands.jsonl`), autosave & resume, full NLHE rules (side pots, incomplete raises, heads-up) with tests. **Zero dependencies** — Node.js ≥ 22, no `npm install`.

> The UI and the characters' table talk are in Chinese for now.

## 🚀 Quick start

**Download a release** — no Node.js needed: [Releases](https://github.com/QianYC/allin-arena/releases/latest)

| | |
|---|---|
| **Windows** | `allin-arena-<version>-windows-x64.zip` → unzip → double-click `start.cmd` |
| **macOS** | `allin-arena-<version>-macos-arm64.tar.gz` (Apple Silicon) / `-macos-x64.tar.gz` → `./start.sh` |
| **Linux** | `allin-arena-<version>-linux-x64.tar.gz` → `./start.sh` |
| **Docker** | `docker run -d -p 127.0.0.1:3095:3095 -v allin-arena:/data ghcr.io/qianyc/allin-arena` |

**Or from source** (Node.js ≥ 22):

```bash
git clone https://github.com/QianYC/allin-arena.git
cd allin-arena
npm start            # http://127.0.0.1:3095  (Windows: double-click start.cmd)
```

On first launch a **setup wizard** asks how to power the table:

| Option | What you need |
|---|---|
| **OpenRouter** | one key for Claude / GPT / Grok / DeepSeek / hundreds of models |
| **OpenAI** / **Anthropic** / **DeepSeek** | an API key |
| **Ollama (local)** | Ollama running on this machine — no key |
| **Any OpenAI-compatible server** | base URL (+ key): LM Studio, vLLM, Groq, gateways … |
| **No-key demo** | nothing — characters play their styles with pre-written lines |

The wizard tests the connection, lists the models and assigns them to the characters by family (Claude → Opus/Sonnet/Haiku, GPT → the dragons, …); you can change any of them. In Docker, config and saves live in `/data`; for Ollama on the host use `http://host.docker.internal:11434/v1`. Keys stay in your local `config.json` (or use env vars `OPENROUTER_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `DEEPSEEK_API_KEY`) and are only sent to the provider you chose. Reopen it any time from **⚙ 设置 → 模型接口**.

`npm run probe` sends a test question to every configured model; `npm run probe:tools` checks function-calling support. Models without tool support automatically fall back to an all-in-the-prompt mode; if a call fails the built-in strategy plays that turn (marked ⚙托管).

## ⚙️ Configuration

Everything is editable in the web settings and saved to `config.json` (`config.example.json` is the template). Models and providers:

```jsonc
"llm": {
  "type": "openai-chat",                      // default route: openai-chat | openai-responses | anthropic-messages
  "baseUrl": "https://openrouter.ai/api/v1",
  "apiKeyEnv": "OPENROUTER_API_KEY",          // or "apiKey": "…"
  "providers": {                              // extra routes a character can use with "provider": "<name>"
    "local": { "type": "openai-chat", "baseUrl": "http://127.0.0.1:11434/v1", "auth": "none" },
    "deepseek": { "type": "anthropic-messages", "baseUrl": "https://api.deepseek.com/anthropic", "apiKeyEnv": "DEEPSEEK_API_KEY" }
  }
},
"ai": [ { "key": "grok", "name": "Grok", "model": "x-ai/grok-4", "style": { "preset": "maniac", "bluff": 0.5 }, "persona": "…" } ]
```

Other useful keys: `startingStack`, `smallBlind` / `bigBlind`, `handsPerLevel` / `blindLevels`, `eliminateBusted`, `defeatStyle` (`flirty` | `classic`), `autoNextHandMs`, `quickReplies` / `quickReplyModel` / `quickReplyProvider`, `sideline`, `aiTools`, `lan`, `slack`. See [README.zh-CN.md](README.zh-CN.md) for the full table, custom characters & art pipeline (`npm run art`), LAN mode and the Slack bridge.

## 🗂 Project layout

```
src/     engine.js (rules) · cards.js (evaluator, equity) · ai.js (model routes, prompts, tool loops) · style.js (poker styles,
         coaching, tilt, opponent stats) · game.js (session) · canned.js (demo lines) · onboarding.js (wizard) · arena-stats.js
         · settings.js · slack.js · server.js
public/  web UI (app.js, settings.js, setup.js, arena.html, audio.js, style.css)
tools/   arena.mjs, art pipeline, probes, dev scripts (demo recorder …)
test/    node --test  (npm test)
```

## ⚠️ Content & art

- The default cast is based on Chinese fan "moe-anthropomorphism" art of AI models; portraits mostly by **ZipZipPipe** (credits and licenses in [public/characters/CREDITS.md](public/characters/CREDITS.md)); poses, stickers and scene cut-outs are AI-derived. All characters are adults; prompts keep things flirty but never explicit. Prefer a plain style? Set `defeatStyle: "classic"`.
- Chips are virtual. Nothing here involves real-money gambling.

## 📄 License

[MIT](LICENSE) (character art: see CREDITS)
