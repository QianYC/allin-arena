# 🃏 All-in Arena — 你 vs 一桌大模型的德州扑克

[English](README.md) · **中文**

> 一张无限注德州扑克桌：你坐一个位置，其余座位都由**大模型**扮演的角色坐着——她们会算底池赔率、会诈唬、会慢打、会在牌桌上嘴你、会发表情包、弃牌后还会在场边起哄，而且每个人都有**自己的牌风**。**自带 Key**（OpenAI、OpenRouter、Anthropic、DeepSeek……）、用 **Ollama 跑本地模型**，或者**免 Key 直接体验**。

![演示](docs/demo.gif)

<sub>30 秒演示 · [高清 MP4](docs/demo.mp4)</sub>

| 开始页：鼠标移到角色身上看人设和牌风 | 一手多人出局 |
|---|---|
| ![开始页](docs/start.jpg) | ![出局场景](docs/knockout-scene.jpg) |
| **牌局中：对话气泡、表情包、快速发言** | **按角色统计：token、入池 / 加注 / 激进** |
| ![牌桌](docs/table-hand.png) | ![统计](docs/stats.png) |

<details><summary>⚙ 设置：每个角色的牌风滑块</summary>

![设置](docs/settings-style.png)

</details>

<details><summary>角色立绘 · 胜利 / 战败姿势 · 表情包</summary>

![立绘与姿势](docs/gallery.png)

![表情包](docs/stickers.png)

</details>

## 🏆 哪个大模型最会打德扑？

内置**大模型擂台**：用真实的游戏代码让 AI 们自己打，跑完生成排行榜——每百手盈利（bb/100，带置信区间）、入池率、加注率、激进度、摊牌率、诈唬率 / 成功率 / 被抓次数、token 和成本。最新一轮（7 个模型 · 150 手 · 裸模型、不给牌风提示）见 **[arena/LEADERBOARD.md](arena/LEADERBOARD.md)**，游戏里打开 `/arena.html`（右上角 🏆 擂台）也能看。

![擂台排行榜](arena/leaderboard.png)

初步结论：150 手只能分出两头——GPT-6.2 Astra 第一，Claude Haiku 垫底（入池 53% 却只有 8% 加注，摊牌只赢 18%）；不给牌风时大模型几乎不诈唬（1841 次决策里转牌 / 河牌诈唬只有 8 次）；花的 token 多少和打得好坏没关系。

```bash
npm run arena -- --hands 150 --mode cash --style off --tools off   # 裸模型、只用提示词的省钱模式
npm run arena -- report                                            # 根据跑过的记录重新生成排行榜
```

- `--style off` 不给牌风提示，比的是模型本身；`--style on` 看角色牌风的效果。`--mode tournament` 反复打淘汰赛并记录名次。
- 每手都即时写进 `arena/results/<run>.jsonl`，中途 Ctrl+C 不丢数据，用 `--resume` 接着跑。价格表可选（`arena/prices.example.json`），有了就能算出每个模型的花费。

---

## ✨ 特色

- **一桌大模型**：默认 9 个角色（Claude 三姐妹、GPT 龙娘三姐妹、Grok、两只 DeepSeek 鲸鱼娘），角色库里还有 Gemini 霓虹猫娘可以随时换上。AI 数量（1–9）、模型、名字、人设、形象、表情全部可配置；支持 OpenAI Chat Completions / Responses、Anthropic Messages 三类接口，OpenAI、OpenRouter、Anthropic、DeepSeek、Ollama、LM Studio、vLLM、Groq 等都能直接用，不同角色可以走不同的提供方；**同一个模型也可以扮演多个不同角色**（每次决策都是独立请求）。
- **免 Key 体验模式**：不接任何大模型也能玩——角色按各自的牌风出牌，说预设好的符合人设的台词，场外插嘴、出局台词、你的快速发言都有。
- **开始页**：一张牌桌场景——所有角色围着牌桌入座，其中一位当荷官；鼠标移到谁身上，谁就描边高亮并显示人设。场景图缺失时退回立绘卡片墙。随时可以点「🎴 阵容」再看。
- **设置界面**：网页右上角「⚙ 设置」——改规则、增删 AI、换模型、写人设、上传或一键生成立绘 / 胜负姿势 / 表情包，保存即写入 `config.json`。
- **盲注逐级上涨**：锦标赛结构，默认每 10 手升一级（10/20 → 15/30 → 20/40 → …），级别和下次升盲显示在页面顶部。
- **完整的无限注规则**：盲注、按钮轮转、最小加注、不完整全下不重开加注、多重边池、余码分配、单挑规则，配单元测试和随机对局的筹码守恒测试。
- **AI 自己查牌局（工具调用）**：轮到 AI 时只告诉它可选行动，它自己决定调用 `get_player_stats()`（对手的入池率 / 加注率 / 激进度）、`get_latest_round()`（这一手：自己的手牌、下注、余额、公共牌、其他人的下注 / 发言 / 表情 / 余额）和 `get_history_rounds(n)`（最近 n 手的完整记录，最多到本局全部）来分析局面、翻旧账；只会看到自己能看到的牌（别人的底牌只在摊牌亮出后可见）。行动记录里的 🔍 显示它查了什么。`aiTools: false` 可切回把信息全部写进提示词的模式；模型不支持工具调用时也会自动退回这种模式。
- **人设与牌桌交流**：每个 AI 有自己的人设，行动时可以说一句话、发一个表情包、两者都发，或者沉默。你说的话它们也会看到并回应。
- **本局统计**：右上角「📊 统计」按角色统计整局的 token 消耗（输入 / 输出 / 思考 / 缓存命中）、决策次数、模型调用轮数、工具调用、平均思考时间、托管次数、行动分布和发言数，结算画面也能直接打开。
- **差异化牌风**：每个角色有自己的牌风（紧凶、陷阱型、跟注站、贪婪大底池、平衡型、随机神秘型、疯子、紧弱摸鱼、松凶推土机，以及按对手数据针对性打法的读人剥削型——对跟注站不诈唬、专偷紧手、给疯子设套），换算成具体参数（入池范围、加注比例、激进度、诈唬 / 持续下注 / 慢打频率、跟注倾向、冒险程度、下注尺度）；每次决策程序会按牌风给出参考和一个随机数，让诈唬和慢打「偶尔」真的发生。输掉大底池会**上头**（按角色的情绪化程度），筹码少时自动转为推或弃。AI 还能调用 `get_player_stats()` 查每个对手的入池率 / 加注率 / 激进度 / 摊牌率来针对性地打。设置里每个 AI 可以选预设牌风，并用滑块微调；阵容里删掉的默认角色可以从「从默认角色添加」一键加回来（读取 `characters.json`），↺ 按钮把角色恢复成默认设置；统计面板显示每人实际打出来的入池 / 加注 / 激进 / 摊牌数据。
- **场外互动**：已经弃牌或全下的 AI 不会闲着——有人全下、摊牌、或者被人点名时，会在场边插嘴、起哄、回嘴（有冷却和频率限制，设置里可以关）。
- **你的快速发言**：轮到你时自动生成 5 句台词——🎭欺骗 / 🙂说实话 / 😈挑衅 / 🥺认怂 / 💕调情，点一下就发；也可以随时自己打字。
- **淘汰赛**：筹码归零就出局。你出局 → 战败结算；有 AI 出局 → 出局场景（同一手出局的角色一起出现在赌场里，头顶是各自的出局台词，鼠标移上去看这一手的牌）；你赢下整桌 → 胜利结算。台词和「惩罚游戏」由对应模型按人设现场生成。
- **观战模式**：你出局后可以让剩下的 AI 血战到底，冠军有专属结算。
- **随机换座**、**断线续玩**（每手结束自动存档，重启后恢复）、**牌谱记录**（`data/hands.jsonl`）。
- **BGM 与音效**：浏览器实时合成的酒廊爵士乐（有人全下时切换紧张的曲子），筹码、发牌、轮到你、胜负都有音效，无需任何音频文件。
- **Slack 接入（可选）**：在 Slack 发 `德扑` 开一个线程，点按钮或回复 `跟` / `加注 300` / `说 …` 出牌；网页和 Slack 实时同步。
- **局域网多人**：同一网络的朋友用浏览器加入，多个真人和一桌 AI 同场。
- **零依赖**：纯 Node.js（≥ 22）+ 原生前端，无需 `npm install`。

> 目前界面和角色的牌桌发言都是中文。

## 🚀 快速开始

**下载发行版**——不用装 Node.js：[Releases](https://github.com/QianYC/allin-arena/releases/latest)

| | |
|---|---|
| **Windows** | `allin-arena-<版本>-windows-x64.zip` → 解压 → 双击 `start.cmd` |
| **macOS** | `allin-arena-<版本>-macos-arm64.tar.gz`（Apple 芯片）/ `-macos-x64.tar.gz` → `./start.sh` |
| **Linux** | `allin-arena-<版本>-linux-x64.tar.gz` → `./start.sh` |
| **Docker** | `docker run -d -p 127.0.0.1:3095:3095 -v allin-arena:/data ghcr.io/qianyc/allin-arena`（配置和存档在 `/data`；用宿主机的 Ollama 时地址填 `http://host.docker.internal:11434/v1`） |

**或者从源码运行**（Node.js ≥ 22）：

```bash
git clone https://github.com/QianYC/allin-arena.git
cd allin-arena
npm start            # 打开 http://127.0.0.1:3095（Windows 可以双击 start.cmd）
```

只需要 Node.js 22 或更新版本。第一次打开时会弹出**设置向导**，选一种方式让桌上的角色「动起来」：

| 方式 | 需要什么 |
|---|---|
| **OpenRouter** | 一个 Key 就能用 Claude / GPT / Grok / DeepSeek 等几百个模型 |
| **OpenAI** / **Anthropic** / **DeepSeek** | 对应的 API Key |
| **Ollama（本地）** | 本机运行着 Ollama，不需要 Key |
| **其他兼容 OpenAI 的接口** | 接口地址（+ Key）：LM Studio、vLLM、Groq、各类网关…… |
| **免 Key 体验** | 什么都不用——角色按牌风出牌、说预设台词 |

向导会测试连接、列出可用模型，并按角色的「出身」自动分配（Claude → Opus / Sonnet / Haiku，GPT → 龙娘们……），每个角色都可以单独改，也可以「全部角色都用这个模型」；还能顺便选生成你快速发言的模型。Key 只保存在本机的 `config.json`（也可以改用环境变量 `OPENROUTER_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `DEEPSEEK_API_KEY`），只会发给你选的那家接口。之后随时可以在「⚙ 设置 → 模型接口」里重新打开向导。

先检查模型是否可用：`npm run probe`（给每个配置的模型发一道测试题，显示耗时和回答）；`npm run probe:tools` 检查能否做工具调用。不支持工具调用的模型会自动改用「全部信息写进提示词」的方式；调用失败时由内置策略代打（界面标「⚙托管」）。

## 🎮 玩法

| 操作 | 网页 | Slack 线程 |
|---|---|---|
| 弃牌 / 过牌 / 跟注 | 按钮，或快捷键 `F` / `C`（空格） | 按钮，或回复 `弃` / `过` / `跟` |
| 加注 | 预设（最小、½池、¾池、1池）+ 滑块，快捷键 `R` | 预设按钮，或回复 `加注 300`（加到本轮总额 300） |
| 全下 | 「全下」按钮 | 按钮，或回复 `梭哈` |
| 发言 | 底部输入框 / 快速发言按钮 | 回复 `说 你想说的话` / 快速发言按钮 |
| 下一手 | 「下一手」，或勾选「自动下一手」（用设置里的间隔，默认 5 秒） | 按钮，或回复 `下一手` |
| 出局后观战 | 结算画面「继续观战」 | 按钮，或回复 `观战`；`暂停` / `继续` |
| 新的一局 | 右上角「新的一局」 | 回复 `新局` |

- 起始筹码 2000，盲注 10/20（可配置）。AI 每次行动约 1–30 秒，取决于模型；模型超时或回答无法解析时由内置的胜率策略代打（界面标「⚙托管」）。
- 右上角 🎵 开关 BGM（浏览器要求先点一下页面才能出声），旁边是音量。

## ⚙️ 配置（`config.json`）

| 字段 | 默认 | 说明 |
|---|---|---|
| `port` | 3095 | 网页端口（只监听 127.0.0.1；开启局域网模式时监听所有网卡） |
| `humanName` | `你` | 你（房主）的名字 |
| `startingStack` / `smallBlind` / `bigBlind` | 2000 / 10 / 20 | 筹码与盲注 |
| `eliminateBusted` | `true` | 淘汰赛；设为 `false` 变成可补码的现金桌 |
| `aiAutoRebuy` | `true` | 现金桌模式下 AI 输光自动补码 |
| `revealAllCards` | `false` | 明牌模式：显示所有 AI 的底牌 |
| `randomSeats` | `true` | 每次新局随机安排 AI 座位（你总在画面下方） |
| `defeatStyle` | `flirty` | 结算画面风格：`flirty`（角色卡 + 撩人台词 + 惩罚游戏）或 `classic`（GAME OVER） |
| `autoNextHandMs` | 0 | > 0 时一手结束后自动发下一手 |
| `spectateDelayMs` | 3000 | 观战时每手之间的间隔 |
| `minActionDelayMs` | 700 | AI 行动的最短展示时间 |
| `knockoutDelayMs` | 12000 | 自动发牌时，K.O. 画面至少停留的时间 |
| `quickReplies` / `quickReplyModel` / `quickReplyProvider` | `true` / 向导里选 | 你的快速发言，以及生成它的（快）模型和提供方 |
| `sideline` | 开启 | 场外互动：`{enabled, chance, cooldownMs, maxPerStreet}` |
| `aiTools` | `true` | AI 用工具调用自己查牌局；`false` 把信息全部写进提示词 |
| `talkMemory` | 300 | AI 能看到的之前几手的牌桌发言条数 |
| `lan` | 关闭 | 局域网模式：`{enabled, password, turnTimeoutMs}`（朋友行动时限，默认 90000 毫秒） |
| `llm.type` / `llm.baseUrl` / `llm.apiKey` / `llm.apiKeyEnv` | 向导生成 | 默认模型接口：`openai-chat`（Chat Completions）/ `openai-responses` / `anthropic-messages` |
| `llm.mode` | | 设为 `demo` 即免 Key 体验模式（不发任何网络请求） |
| `llm.timeoutMs` / `llm.maxOutputTokens` / `llm.decisionTimeoutMs` | 45000 / 4000 / 自动 | 单次请求超时、输出上限、每次决策的总时限 |
| `imageModel` | `gpt-image-1` | `npm run art` 用的图像模型 |
| `stickers` | 6 种 | 表情包定义：`{id: {label, emoji, prompt}}` |
| `handsPerLevel` / `blindLevels` | 10 / 自动 | 每隔几手升一级盲注（0 = 固定盲注）；级别列表 `[[10,20],[15,30],…]`，不写则按起始小盲自动生成，最后一级之后每级翻倍 |
| `llm.providers` | | 额外的模型提供方，见「多个模型提供方」 |
| `scene` | | 开始页牌桌场景：荷官是谁、房间 / 牌桌 / 荷官装扮的生成提示词 |
| `ai[]` | 9 个角色 | 1–9 个，见下 |
| `slack` | 关闭 | 见「Slack 接入」 |

这些大多可以直接在网页的「⚙ 设置」里改。换模型、模型参数、人设、头像、表情等改完**从下一手起生效**（新角色接手原座位的筹码）；AI 数量、起始筹码、盲注、你的名字在**新的一局**生效（设置里有「保存并开新局」）；局域网开关保存后立即生效；端口和 Slack 配置需要重启。

## 🔌 多个模型提供方

默认所有角色都走 `llm` 里配置的接口。某个角色要用别的服务时，在 `llm.providers` 里声明一个提供方，再给角色写 `"provider"`：

```jsonc
"llm": {
  "type": "openai-chat",
  "baseUrl": "https://openrouter.ai/api/v1",
  "apiKeyEnv": "OPENROUTER_API_KEY",
  "providers": {
    "local": { "type": "openai-chat", "baseUrl": "http://127.0.0.1:11434/v1", "auth": "none" },
    "deepseek": { "type": "anthropic-messages", "baseUrl": "https://api.deepseek.com/anthropic", "apiKeyEnv": "DEEPSEEK_API_KEY" }
  }
},
"ai": [ { "key": "dsflash", "name": "DeepSeek Flash", "provider": "deepseek", "model": "deepseek-flash", "…": "…" } ]
```

- `type`：`openai-chat`（Chat Completions，覆盖面最广）、`openai-responses`（OpenAI Responses）或 `anthropic-messages`（Anthropic、DeepSeek 等 Messages 兼容接口）；三种都支持工具调用，不支持的模型自动退回提示词模式。
- 鉴权：`apiKey`、`apiKeyEnv`（环境变量名），本机接口可以 `"auth": "none"`。
- 推理强度 `reasoning`（`off` / `low` / `medium` / `high`）按接口映射；Messages 接口的短台词（场外插嘴、出局台词、快速发言）总是关闭思考，出得更快。
- 设置页的模型下拉框会把每个提供方的模型单独分组列出。

## 🎭 自定义 AI、人设、形象和表情

`ai[]` 里每一项就是一个座位（也可以在「⚙ 设置 → AI 角色」里可视化编辑）。想让同一个模型演两个角色，就写两项、用同一个 `model`、不同的 `key` / 名字 / 人设：

```jsonc
{
  "key": "grok",                 // 美术目录名：public/characters/grok/
  "name": "Grok",                // 显示名
  "model": "grok-4.7",           // 接口里的模型 id —— 换成任何你想要的模型
  "reasoning": "low",            // 可选：推理强度（不支持的模型会忽略）
  "avatar": "😈",                 // 没有立绘时的头像
  "color": "#e6b422",
  "title": "金发小恶魔",           // 人设称号
  "persona": "成年女性，……毒舌嘴欠，口癖是叫人「杂鱼～」……",   // 写进系统提示词，决定它的说话风格
  "portraitPos": "62% 6%",       // 可选：结算卡上立绘的裁切位置
  "faceFocus": "61% 15%",        // 可选：座位小头像对准脸的位置
  "portraitCredit": "立绘：……",   // 可选：卡片上的署名
  "portraitUrl": "https://…",    // 可选：公网图片地址（Slack 消息里的小图）
  "art": {                       // 可选：npm run art 用的素材来源与提示词
    "source": "https://…",       //   直接下载的立绘
    "prompt": "…", "reference": "https://…",   //   或者：用图像模型生成（可带参考图）
    "look": "…",                 //   补充外观描述
    "win": "…", "lose": "…"      //   胜利 / 战败姿势描述
  }
}
```

**美术目录**（全部可选，缺什么就退回 emoji）：

```
public/characters/<key>/
  portrait.png          立绘
  win.png  lose.png     胜利 / 战败姿势
  stickers/<id>.png     表情包；文件名就是表情 id（可以是中文），标签写在 config.stickers
```

自己画、自己找、或者让图像模型生成都行：

```bash
npm run art                     # 全部：缺立绘的下载/生成 → 胜负姿势 → 表情包 → 开始页场景（图很多，较慢）
npm run art:portraits -- grok   # 只处理某个角色
npm run art:stickers -- --force # 重新生成（覆盖已有文件）
npm run art:scene               # 只生成开始页场景：房间、牌桌、每个角色的入座图和荷官图（透明背景）
```

表情包生成后是 1024px，Windows 上可以用 `powershell -File tools/shrink.ps1` 按比例缩到 256px（原图备份在 `data/art/stickers/`）。任何一张图生成失败时脚本以退出码 1 结束，设置页里会显示「失败」。

## 📶 局域网模式（多个真人同桌）

同一个 Wi-Fi / 局域网里的朋友可以用自己的电脑或手机浏览器加入，和桌上的 AI 一起打：

1. 房主在「⚙ 设置 → 牌局」里打开「局域网模式」（可选设置房间密码、每人行动时限），保存后立即生效。
2. 右上角出现「📶 局域网」，点开能看到局域网地址（如 `http://192.168.0.10:3095`）和已加入的玩家。第一次开启时 Windows 防火墙可能会弹窗，请允许 Node.js 访问专用网络。
3. 朋友打开地址、起个名字就加入了。还没开打时立刻入座，否则在**下一局**入座（房主点「新的一局」）。

- 每个人只看得到自己的底牌，各自有出牌按钮、快速发言和战败画面；座位以自己为视角排列在牌桌下方。
- 房主（在服务器这台电脑上打开页面的人）负责发牌、开新局、改设置、踢人；朋友超时未行动会被自动过牌 / 弃牌（默认 90 秒）。
- 所有真人都出局后可以继续观战，看 AI 打到最后。

## 💬 Slack 接入（可选）

游戏本身不保存 Slack token，而是通过一个本地「Slack 桥」收发消息。只要你的桥实现下面两个接口就能接上（请求头都带 `x-bridge-token: <token 文件内容>`）：

- `POST {bridgeUrl}/api` `{method, params}` → 原样调用 Slack Web API 并返回结果（用到 `chat.postMessage`、`chat.update`、`chat.getPermalink`、`files.getUploadURLExternal`、`files.completeUploadExternal`；需要 `chat:write`、`files:write` 权限，按钮需要开启 Interactivity）。
- `POST {bridgeUrl}/hook` `{name, url, trigger, start, addThread}` → 登记转发规则：之后把**登记过的线程里的消息**、**匹配 `trigger` 的顶层消息**、以及 **`action_id` 以 `hook:poker:` 开头的按钮点击**，以 JSON POST 到游戏的 `url`（`/slack/hook`）。游戏不在线时可按 `start` 命令把它拉起来。

然后在 `config.json` 里打开：

```json
"slack": {
  "enabled": true,
  "channel": "C0123456789",
  "mention": "U0123456789",
  "bridgeUrl": "http://127.0.0.1:3091",
  "bridgeTokenFile": "/path/to/bridge/http-token"
}
```

在 Slack 里发 `德扑` 开新线程，或在网页右上角点「同步到 Slack」。观战时能看到所有人的底牌，每手每一轮的行动都会实时更新到线程里。

## 🗂 项目结构

```
src/
  cards.js        牌型评估、蒙特卡洛胜率
  engine.js       牌局引擎（下注轮、边池、摊牌）
  ai.js           模型接口（Chat Completions / Responses / Messages）、提示词、工具调用循环、快速发言、兜底策略
  style.js        牌风参数、每次决策的牌风参考、上头、对手数据
  canned.js       免 Key 体验模式的预设台词
  onboarding.js   设置向导：提供方预设、连接测试、按角色分配模型
  rounds.js       给 AI 查询用的牌局记录（本手 / 历史几手）
  game.js         牌桌会话：淘汰 / 观战 / 存档 / 局域网玩家 / 角色美术 / 结算台词 / 统计
  arena-stats.js  擂台统计：bb/100、诈唬、成本……
  settings.js     设置页的接口：读写 config.json、模型列表、上传 / 生成美术
  slack.js        Slack 镜像与指令解析
  server.js       HTTP + SSE
public/           网页：app.js（牌桌）、settings.js（设置页）、setup.js（向导）、arena.html（擂台）、audio.js（合成 BGM）、style.css
characters.json   默认角色库（设置页「从默认角色添加」「恢复默认」从这里读取）
tools/            arena.mjs 擂台、art.mjs 美术流水线、probe-*.mjs 模型检查、dev/ 调试与录屏脚本
test/             node --test
```

运行测试：`npm test`。

## ⚠️ 关于内容与美术

- 默认角色参考了中文社区对各家模型的二创拟人形象（「Claude 大小姐」「GPT 龙娘」「Grok 娘」等），立绘作者主要是 B 站 UP 主 **ZipZipPipe**，版权归原作者所有；胜负姿势和表情包是以这些立绘为参考的 AI 衍生图。详细来源见 [public/characters/CREDITS.md](public/characters/CREDITS.md)。如果你是作者并希望撤下，请开 issue。不喜欢魅惑风的结算画面可以设 `defeatStyle: "classic"`。
- 所有角色设定都是成年人；生成台词和图片的提示词明确要求「可以调情但不露骨、不涉及裸露」。改人设时也请保持这一点。
- 筹码是虚拟的，本项目与任何真钱赌博无关。

## 📄 License

[MIT](LICENSE)
