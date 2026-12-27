<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg">
  <img src="docs/images/logo.svg" width="112" alt="知错 · Errata 的 logo：两行文字，一行下面有一条红色波浪线，右下角是一个对勾">
</picture>

# 知错 · Errata

**标错 → 保存证据 → 确认原因与正确行为 → 告知模型 → 回归验证 → 按需长期记住**

Errata 是面向 DeepSeek Harness 的 Web 端人工质检插件。它把会话、推理和工具调用放到一张地图上，帮助用户找到错误、保存证据、形成防错规则，并验证后续结果。

[![Main Branch Tests](https://github.com/xiu35909-arch/errata/actions/workflows/main-tests.yml/badge.svg)](https://github.com/xiu35909-arch/errata/actions/workflows/main-tests.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js 22.19+](https://img.shields.io/badge/Node.js-22.19%2B-339933.svg)](https://nodejs.org/)
[![DeepSeek Harness 0.2.2-rc.5](https://img.shields.io/badge/DeepSeek%20Harness-0.2.2--rc.5-4D6BFE.svg)](#快速开始)

[它能帮你做什么](#它能帮你做什么) · [核心：质检闭环](#核心质检闭环) · [先看效果](#先看效果) · [快速开始](#快速开始) · [人工质检指南](docs/human-review.md) · [旧版迁移](#从旧版-tracefix-迁移) · [常见问题](#常见问题)

</div>

---

## 它能帮你做什么

<table>
<tr><th align="left" width="22%"><img src="docs/images/spacer.png" width="2000" height="1" align="left" alt="">你手上有</th><th align="left" width="20%">你的动作</th><th align="left" width="58%">你拿到</th></tr>
<tr><td>💬 一条看着不对劲的 Agent 回答</td><td>在地图上点开回答，选中原文片段，点「标错」</td><td>一条锚定原文的错误记录：哪里错了、原因与依据、正确行为 / 验收标准、以后如何避免。先保存到错误集，再由你确认</td></tr>
<tr><td>🔎 一段可疑的推理或工具调用</td><td>展开「推理过程」或工具记录，点「标错此推理」或「审查此工具」</td><td>带来源与类型的证据：标错推理时保留来源消息与推理类型，原文校验只针对所选推理；审查工具时记录这次调用是否无关、参数是否错误、结果是否被误用及对应依据</td></tr>
<tr><td>🈶 一段看不懂的推理原文或工具记录</td><td>推理点「生成中文总结与译文」；展开工具记录后点「生成中文解读」</td><td>简短中文总结 ＋ 可按需展开的完整译文 / 中文说明，可随时切回原文核对；结果按原文内容与来源缓存，最近 100 条可复用</td></tr>
<tr><td>🔁 一个不想再犯的错误</td><td>「告知模型并纠正」→「发起回归验证」→ 启用防错规则</td><td>纠正分支里的一次反馈、一次由你判定「通过 / 未通过 / 待核实」的复测，以及按「仅来源会话 / 当前工作区」生效的长期防错规则</td></tr>
</table>

画布上被标过错的回答会带上「质检 N」徽标（已确认但未通过复测的显示「待复测」），顶部可按「质检：有质检 / 待复测」筛选会话；错误集支持按关键词与状态搜索、统计、JSON 导入导出和「导出复盘 Markdown」，新建记录可套用规则模板，纠正结果返回后可一键「接着发起回归验证」。卡片详情里有「可疑点」提示（如工具调用失败但回答未说明 / 仍称成功、声称查过外部资料却没有联网或 MCP 工具调用、声称运行或查看过本地内容却没有本地工具调用），点「以此标错」会带着候选原文和预填说明打开质检表单——只是启发式提示，是否成立由你核对。复测结果里又发现新错误时，可以直接从复测结果「接着标错」形成记录链；质检面板支持 ↑/↓ 在错误集列表间移动、⌘/Ctrl+Enter 保存。

## 核心：质检闭环

在原有会话地图上，Errata 加了一条可追溯的改进流程：每个错误先落回原文证据，由人确认原因，最后才变成规则：

```mermaid
flowchart LR
    A["🗺️ 会话地图"] -->|点开回答| B["✕ 人工标错"]
    B -->|保存原文证据| C["📌 错误集"]
    C -->|你确认原因与正确行为| D["✅ 防错规则"]
    D -->|告知模型并纠正| E["🌿 原生分支"]
    E -->|发起回归验证| F["🧪 人工判定"]
    F -->|通过并启用| G["🧠 长期记忆"]
    G -->|带入下一次任务| A
```

三层各管一段，边界写死在代码里：

- **DeepSeek Harness** 是唯一事实来源：创建与打开会话、追问、分支、归档、模型与工具执行、权限判定都由 DSH 原生负责，Errata 不改写会话日志。
- **Errata** 负责呈现与记录：把已提交的会话事件投影成卡片、标注错误、保存错误集、注册长期规则上下文、缓存中文解读；发送纠正与验证都走 DSH 原生接口，不另起一套 Agent 运行时。
- **你** 负责判断：确认错误、核对发送前的完整预览、阅读实际返回并判定通过与否。「人工通过」只能由你来填。

## AI 和代码各管一段

模型只在需要语言理解的地方出现，每一处都有代码兜底：

<table>
<tr><th align="left" width="18%"><img src="docs/images/spacer.png" width="2000" height="1" align="left" alt="">环节</th><th align="left" width="38%">模型做什么</th><th align="left" width="44%">代码守住什么</th></tr>
<tr><td>中文总结与译文</td><td>按需用原会话模型生成简短中文总结和完整译文</td><td>只在点击时发一次不带工具的独立请求，不新增会话、不改写原消息；原文已是中文也照常总结；失败保留原文并允许重试，不把失败或截断的输出保存成成功译文</td></tr>
<tr><td>请模型提出规则</td><td>给出「原因与依据」「正确行为」「防错规则」的草稿建议</td><td>建议只能填入草稿，必须重新审核确认；模型建议不会自动成为正式规则</td></tr>
<tr><td>告知模型并纠正</td><td>在纠正分支里回应错误、原因、期望和防错规则</td><td>从来源回答创建 DSH 原生分支，原会话记录保留；发送前必须核对完整预览；超时不自动重试</td></tr>
<tr><td>回归验证（复测）</td><td>在新会话里回答复测问题</td><td>带入验证问题与目标防错规则；只取该次运行的新一轮完成输出，不把继承的旧答案混成复测结果；通过与否只能由你判定</td></tr>
</table>

模型不可用或调用失败时，标错、错误集、导出与人工判定照常可用；只有「生成中文总结与译文」和工具记录的「生成中文解读」必须使用原会话模型，历史会话的模型已不可用时会报错，不会自动换用其他供应商。

## 先看效果

下面是一条真实场景走完质检闭环的样子（节选自[人工质检指南](docs/human-review.md)）：用户说「7 人团建，总预算 1400 元」，模型按「每人 1400 元」规划。

<table>
<tr><th align="left" width="20%"><img src="docs/images/spacer.png" width="2000" height="1" align="left" alt="">记录项</th><th align="left" width="80%">内容</th></tr>
<tr><td>原文证据</td><td>错误集保存原话与错误片段；错误片段必须出自原文，不能用转述冒充</td></tr>
<tr><td>原因与依据</td><td>把总额误作人均</td></tr>
<tr><td>正确行为</td><td>合计不超过 1400 元</td></tr>
<tr><td>防错规则</td><td>明确预算口径、人数并核对合计</td></tr>
<tr><td>复测</td><td>换一个新案例「3 人，总预算 600 元」检查规则能否迁移；不能仅因为模型道歉就判定通过</td></tr>
</table>

<table>
<tr>
<td width="50%"><img src="docs/images/errata-map.jpg" alt="会话地图：会话卡片、追问分支与右侧整轮详情"></td>
<td width="50%"><img src="docs/images/native-webui.jpg" alt="DeepSeek Harness 原生界面顶部的「对话 / 会话地图」切换"></td>
</tr>
<tr>
<td align="center">会话地图：链条、分支和整轮详情，在同一张画布上查看</td>
<td align="center">装进 DSH 后，原生「对话」与「会话地图」一键切换</td>
</tr>
</table>

---

## 快速开始

开始前准备两样东西：

<table>
<tr><th align="left" width="20%"><img src="docs/images/spacer.png" width="2000" height="1" align="left" alt="">准备</th><th align="left" width="30%">用来做什么</th><th align="left" width="50%">说明</th></tr>
<tr><td>DeepSeek Harness</td><td>宿主：会话、分支、模型和工具都在这里运行</td><td>桌面 App 或命令行 <code>dsh web</code> 都可以；已在 0.2.2-rc.5 验证</td></tr>
<tr><td>Node.js</td><td>构建检查与测试</td><td>建议 24，最低 22.19.0。本版本通过 GitHub 源码安装，未发布 npm 包</td></tr>
</table>

### 🧭 先确认：要装进哪一套 profile

DSH 按 profile 分套安装插件，桌面 App 和命令行各用一套，互不影响：

<table>
<tr><th align="left" width="34%"><img src="docs/images/spacer.png" width="2000" height="1" align="left" alt="">你平时怎么用 DSH</th><th align="left" width="14%">要装的 profile</th><th align="left" width="52%">安装命令（在仓库目录里）</th></tr>
<tr><td>桌面 App（DeepSeek Harness 客户端）</td><td><code>desktop</code></td><td><code>dsh plugin --profile desktop add "link:$(pwd)"</code></td></tr>
<tr><td>命令行 <code>dsh web</code> / 浏览器访问</td><td><code>web</code></td><td><code>dsh plugin --profile web add "link:$(pwd)"</code></td></tr>
</table>

> **自检口诀：装完顶部看不到「会话地图」开关，就是装到另一套去了**，把 `--profile` 换成另一套的名字再装一次即可。装到没有列出该插件的 profile 时，插件保持静止，不会启动第二个 HTTP 服务或模型运行时。

### 🖥 桌面 App 安装

在长期保留的目录中运行：

```sh
git clone https://github.com/xiu35909-arch/errata.git
cd errata
npm run build
dsh plugin --profile desktop add "link:$(pwd)"
```

macOS 找不到 `dsh` 命令时，最后一步换成：

```sh
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add "link:$(pwd)"
```

桌面 App 装完需要**完全退出并重新打开（重启 App）**，再进入「会话地图」。不要删除已链接的本地目录。

### 💻 命令行 Web 安装

把 `desktop` 换成 `web`：`dsh plugin --profile web add "link:$(pwd)"`，然后重启 `dsh web` 并刷新页面。

> 从旧版 TraceFix（`dsh-synapse`）升级：包名、路由和数据目录已统一改为 `dsh-errata` / `errata`，旧数据会自动迁移，步骤见[从旧版 TraceFix 迁移](#从旧版-tracefix-迁移)。

### 🚶 开始使用：走一遍质检闭环

1. 打开会话地图并选中工作区，点击回答卡片。
2. 展开「推理过程」或工具记录；需要中文时，推理点「生成中文总结与译文」，工具记录点「生成中文解读」。
3. 选中原文片段，点击「标错此推理」或「标错」，填写错误依据。
4. 保存、确认并按需启用防错规则，再执行纠正或回归验证。
5. 需要跨任务应用规则时，在错误集中开启工作区长期记忆。

中文总结与译文会使用原会话模型额度，已保存结果可复用。质检始终以原文为准。长期记忆不会训练模型参数，也不保证以后不再犯错。每个按钮的完整流程和边界见[人工质检指南](docs/human-review.md)。

---

## 数据放在哪

质检数据单独存放，不改写 DSH 历史：

<table>
<tr><th align="left" width="26%"><img src="docs/images/spacer.png" width="2000" height="1" align="left" alt="">文件</th><th align="left" width="48%">内容</th><th align="left" width="26%">谁写入</th></tr>
<tr><td><code>&lt;dataFile&gt;.reviews.json</code></td><td>错误集、防错规则、版本与确认状态、每一轮运行记录与验证结论、工作区长期记忆开关</td><td>Errata</td></tr>
<tr><td><code>&lt;dataFile&gt;.reviews.json.reasoning.json</code></td><td>推理中文解读缓存（最近 100 条）。0.5.x 写在错误集文件里的旧缓存会在下次保存时自动迁移</td><td>Errata</td></tr>
<tr><td><code>$DSH_HOME/errata/workspaces.json</code></td><td>画布组织状态：工作区映射、卡片布局、分支锚点。删掉它只重置画布，不删会话</td><td>Errata（会话地图）</td></tr>
<tr><td>DSH 会话日志</td><td>会话、追问、分支、模型与工具执行的记录</td><td>DSH 原生；Errata 只读，纠正与复测通过原生接口创建新分支或会话</td></tr>
</table>

错误集支持 JSON 导出与导入（`errata-errors.json`）：导入的记录一律回到「待确认」且规则不启用，重复记录自动跳过。导出包含原文片段和模型结果，分享前请核对其中的业务信息。长期规则默认关闭，最多同时带入 10 条、总长不超过 16000 字，超限会提示精简，不会静默丢弃。

---

## 从旧版 TraceFix 迁移

0.5.x 及更早的版本叫 TraceFix，包名、路由、数据目录和浏览器存储都用 `dsh-synapse` / `synapse`。改名后统一为 `dsh-errata` / `errata`，旧数据会自动迁移：

<table>
<tr><th align="left" width="22%"><img src="docs/images/spacer.png" width="2000" height="1" align="left" alt="">要换的东西</th><th align="left" width="40%">旧</th><th align="left" width="38%">新</th></tr>
<tr><td>仓库与包名</td><td><code>tracefix</code> / <code>dsh-synapse</code></td><td><code>errata</code> / <code>dsh-errata</code></td></tr>
<tr><td>路由与页面入口</td><td><code>/synapse/</code></td><td><code>/errata/</code></td></tr>
<tr><td>画布与错误集数据</td><td><code>$DSH_HOME/synapse/workspaces.json</code>（含 <code>.reviews.json</code>）</td><td><code>$DSH_HOME/errata/workspaces.json</code>，首次启动时自动搬过去</td></tr>
<tr><td>浏览器里的画布偏好</td><td>localStorage 的 <code>dsh-synapse:*</code></td><td><code>dsh-errata:*</code>，首次打开时自动复制；新键已有值时不覆盖</td></tr>
<tr><td>DSH 原生会话与日志</td><td colspan="2">不变。会话、分支、模型和工具记录都在 DSH 自己那里，不随插件改名移动</td></tr>
</table>

升级步骤：

```sh
dsh plugin --profile desktop remove dsh-synapse     # 命令行 Web 换成 --profile web
git clone https://github.com/xiu35909-arch/errata.git
cd errata
npm run build
dsh plugin --profile desktop add "link:$(pwd)"
```

完全退出并重新打开 DSH。第一次启动时插件把 `$DSH_HOME/synapse/` 整体搬到 `$DSH_HOME/errata/`（目标已有数据时不覆盖、原样保留旧目录）；迁移成功后旧目录会被清理，不会留下两份。浏览器第一次打开地图时，把 `dsh-synapse:` 开头的画布偏好复制到新前缀。

---

## 常见问题

**长期记忆会训练模型，或者保证模型以后不再犯错吗？**
不会。规则以运行上下文的形式带入模型请求，不改变模型参数，也不保证以后不再犯错。规则会占用上下文长度；已经发出的请求不被追溯修改；错误集读取失败或规则超限时会阻止当前请求并提示错误，避免继续沿用过期规则。

**长期记忆在哪些地方生效？**
只覆盖当前 DSH 安装能读取到的同一工作区：原生「对话」和「会话地图」都生效，不需要一直打开地图。不同步到 DeepSeek 官网、其他设备或未加载该插件的 profile。规则范围为「仅来源会话」或「当前工作区」，来源会话规则不会自动扩展到其他分支。

**中文总结与译文怎么计费？要另外配 API Key 吗？**
不用另配。生成时使用原会话记录的模型做一次独立请求（不带工具、不新增会话），首次生成会消耗该模型的额度；之后命中缓存不再请求。历史会话的模型已不可用时会报错，不会自动换用其他供应商。中文内容只是辅助解读，不作为新的原始证据——切回原文再标错。

**我改了错误的原因或规则，之前的复测结果还算数吗？**
不算。修改原因、期望或规则后，记录回到「待确认」并停用；运行记录和验证结论关联规则版本，旧版本的复测结果不能充当新版本的验证。升级后请完全退出并重开 DSH；0.6.0 改名迁移会保留错误集里的长期记忆开关，如果重开后开关未生效，重新勾选一次即可。

**复测通过就代表准确率提升了吗？**
不代表。当前复测是单轮检查，不重放原任务的完整文件环境、工具副作用或权限状态；一次通过也不能代表整体准确率提升，真实对比需要固定模型、工具环境和独立测试案例。模型操作仍由 DSH 原有权限控制。Errata 只审查能读到的回答、工具输入输出与可核验决策，不声称揭示模型全部内部思考。

**我的数据会被上传到哪里？**
会话与推理本来就在你本机的 DSH 日志里，Errata 不会额外发到别处。「生成中文总结与译文」「生成中文解读」「请模型提出规则」「告知模型并纠正」「回归验证」都走你在 DSH 里配置的模型服务，且只有点击后才会发出。

**旧版 TraceFix（dsh-synapse）要重新安装吗？数据会丢吗？**
要换装新包名 `dsh-errata`，数据不会丢：插件第一次启动时自动把 `$DSH_HOME/synapse/` 搬到 `$DSH_HOME/errata/`，浏览器偏好也会自动复制到 `dsh-errata:` 前缀。步骤见[从旧版 TraceFix 迁移](#从旧版-tracefix-迁移)。

**Windows 能用吗？**
未在 Windows 上验证过。Errata 本身是纯 JavaScript 的 Web 插件，没有平台专属依赖；测试在 macOS 与 GitHub Actions 的 Ubuntu 环境中运行。能否安装取决于 DeepSeek Harness 是否支持你的系统。

---

## 项目结构

<table>
<tr><th align="left" width="24%"><img src="docs/images/spacer.png" width="2000" height="1" align="left" alt="">位置</th><th align="left" width="76%">用途</th></tr>
<tr><td><a href="index.js">index.js</a></td><td>Host 端入口：注册 <code>/errata</code> 路由、会话事件监听、正文读取、错误集与中文解读接口</td></tr>
<tr><td><a href="client.js">client.js</a> · <a href="app.js">app.js</a> · <a href="styles.css">styles.css</a></td><td>会话地图：客户端桥接、画布应用（卡片、聚焦与折叠、分支、快捷追问）与样式</td></tr>
<tr><td><a href="review-ui.js">review-ui.js</a> · <a href="review.css">review.css</a></td><td>人工质检面板：标错表单、错误集、纠正、复测与中文解读</td></tr>
<tr><td><a href="reviews.js">reviews.js</a> · <a href="review-api.js">review-api.js</a></td><td>错误集存储、版本与确认状态、规则范围，以及质检 API</td></tr>
<tr><td><a href="review-memory.js">review-memory.js</a></td><td>长期记忆：通过 <code>systemPrompt.context()</code> 注册运行上下文，在 <code>agent/pre-step</code> 读取最新规则</td></tr>
<tr><td><a href="reasoning-zh.js">reasoning-zh.js</a></td><td>推理中文解读：独立请求、提示词约束与结果缓存</td></tr>
<tr><td><a href="session-bodies.js">session-bodies.js</a> · <a href="browser-cache.js">browser-cache.js</a></td><td>正文与日志的读取预算（分页、截断提示、LRU 缓存）与浏览器端请求缓存</td></tr>
<tr><td><a href="cordis.patch.yml">cordis.patch.yml</a> · <a href="deepseek-mark.svg">deepseek-mark.svg</a></td><td>DSH 插件包清单与界面用到的 DeepSeek 标记</td></tr>
<tr><td><a href="support-prompt-preview.html">support-prompt-preview.html</a></td><td>首次使用支持提示的静态预览页（开发用）</td></tr>
<tr><td><a href="CHANGELOG.md">CHANGELOG.md</a></td><td>版本更新记录（0.6.0 改名为 Errata 的变更与迁移要点）</td></tr>
<tr><td><a href="docs/">docs/</a></td><td>人工质检指南、架构与数据边界、开发说明、中文与英文指南</td></tr>
<tr><td><a href="test/">test/</a></td><td>304 项自动测试，以及可选的本机 DSH 原生接口检查与浏览器验收脚本</td></tr>
<tr><td><a href=".github/workflows/">.github/workflows/</a></td><td>CI：<code>main-tests.yml</code>（推送到 main）与 <code>pr-tests.yml</code>（Pull Request）运行构建与全部测试</td></tr>
</table>

## 开发与验证

```sh
npm run build                  # 语法检查：node --check 覆盖 index.js、client.js、app.js、reviews.js 等 10 个模块
npm test                       # 304 项自动测试（node --test test/*.test.js）

node test/review-browser.mjs   # 浏览器验收（CI 由 browser-tests.yml 运行），需要 Playwright 和 Chromium；模型结果均为明确标记的测试数据
                               # 可用 PLAYWRIGHT_MODULE、CHROME_PATH、REVIEW_ARTIFACTS 指定模块、Chrome 与截图目录
```

浏览器验收使用明确标记的模拟推理和模型回复；另有本机 DSH 原生接口兼容性检查（`test/review-memory-native.mjs`、`test/reasoning-zh-native.mjs`），不代替真实模型联调。详见[开发说明](docs/development.md)。

## 文档导航

<table>
<tr><th align="left" width="46%"><img src="docs/images/spacer.png" width="2000" height="1" align="left" alt="">我想…</th><th align="left" width="54%">看这里</th></tr>
<tr><td>第一次用，把人工质检完整走一遍</td><td><a href="docs/human-review.md">人工质检指南</a></td></tr>
<tr><td>理解架构、数据边界与 Harness 兼容性</td><td><a href="docs/architecture.md">架构与数据边界</a></td></tr>
<tr><td>开发、构建、本地加载与 CI</td><td><a href="docs/development.md">开发说明</a></td></tr>
<tr><td>中文指南</td><td><a href="docs/zh-CN/README.md">docs/zh-CN/README.md</a></td></tr>
<tr><td>English guide</td><td><a href="docs/en/README.md">docs/en/README.md</a></td></tr>
</table>

---

<div align="center">

作者：**小貅** · [MIT 许可证](LICENSE) · [GitHub 主页](https://github.com/xiu35909-arch)

</div>
