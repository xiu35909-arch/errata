# 更新记录

## 0.7.0 — 2026-12-22

- 画布卡片「质检 N」徽标（已确认未通过复测显示「待复测」）；画布顶部新增质检筛选：全部 / 有质检 / 待复测。
- 错误集：搜索框 + 状态筛选、统计行（已确认 / 规则启用 / 复测通过 / 待复测）；新增「导入错误集 JSON」（导入记录回到待确认、规则不启用、重复自动跳过）。
- 请求校验对齐 DSH `isTrustedApiRequest`：默认端口按 Origin 的 scheme 归一化、拒绝空或非 http(s) 的 Origin；畸形 `trustedHosts` 条目在加载时报错。
- `snapshotEvents()` 被移除时的回退：回放与正文读取改用磁盘日志（`collectLogEvents` / `SessionLogReader`）。
- ReviewStore：按 mtime 缓存解析结果、修改时不再全量重读；中文解读缓存拆到 `<错误集文件>.reasoning.json`（旧字段自动迁移），缓存写入不再重写错误集文件。
- 可访问性：质检面板小字对比度提升（opacity 0.65 → 0.8）。
- 错误集新增「导出复盘 Markdown」；纠正结果返回后可一键「接着发起回归验证」；新建记录可套用规则模板（口径 / 单位、工具 / 事实、遗漏约束、格式）。
- 卡片详情新增「可疑点」启发式提示：工具调用失败未说明 / 仍称成功、声称查过外部资料但无联网或 MCP 工具调用、声称运行或查看过本地内容但无本地工具调用；点「以此标错」预填候选原文与说明（不自动保存）。
- 修复 `test/api-trust.test.js` 的清理竞态（后台首次保存可能晚于临时目录删除）。
- 复测结果里又发现新错误时，可直接「接着标错」（用复测会话的回答开新记录，形成记录链）；质检面板支持 ↑/↓ 在错误集列表移动、⌘/Ctrl+Enter 保存。
- 新增 `browser-tests.yml`：在 CI 里用 Playwright Chromium 跑 `test/review-browser.mjs` 浏览器验收并上传截图。
- 工具记录支持「生成中文解读」：展开工具记录后用原会话模型概括这次调用并给出参数与结果的中文说明（与推理解读共用 `/reasoning-zh` 接口，带 `callId` 时切换工具专用提示词与缓存键）。
- `docs/zh-CN/README.md` 与 `docs/en/README.md` 扩写为完整指南；新增 dependabot（GitHub Actions 每周检查）。
- 测试 297 项。

## 0.6.0 — 2026-12-21

- 改名：TraceFix / `dsh-synapse` → **知错 · Errata** / `dsh-errata`。路由 `/synapse/` → `/errata/`，localStorage 前缀 `dsh-synapse:*` → `dsh-errata:*`，数据目录 `$DSH_HOME/synapse/` → `$DSH_HOME/errata/`（首次启动自动迁移，成功后清理旧目录；旧版 profile 需先 `remove dsh-synapse` 再 `add` 新目录）。
- 安全：`/errata/api` 增加 `Origin` / `Sec-Fetch-Site` 跨站校验；`trustedHosts` 支持 `host:port` 精确匹配与裸主机名通配，并接受 `[::1]` 与 `127.0.0.0/8`；校验 `dshSessionId` 不能逃出会话日志目录；`tool/result.error.reason` 正常展示。
- 修复：已关闭会话的复测结果一直 `pending`；`syncSessions` 新建的线程缺少投影回放导致地图没有卡片；`errata:fork-session` 失败回包缺少 `requestId` 导致 RPC 空等 20 秒；分支草稿在发送失败后重试会重复 fork；“正在回复”匹配不再依赖浏览器时钟；迟到的 `map-ready` 不会重新打开已关闭的地图；消息只接受来自地图 iframe / 父窗口的 `postMessage`；流式回复按帧合并；预览截断不再切开 emoji 代理对；`readJson` 拒绝非对象 JSON；锁文件同 PID 过期判定与陈旧锁抢占竞态；启动时遇写锁不再让整个 store 失败；迁移复制路径改为临时文件 + rename。
- 文档：README 按 agent-workshop 版式重写并新增「从旧版 TraceFix 迁移」；`docs/architecture.md` 更新请求校验与 fork 归属说明；CI 增加 Node 24 矩阵；`prepare` 改用 npm。
- 测试：新增迁移、请求校验、同步投影、关闭日志复测等用例，共 292 项。

## 0.5.13 — 2026-12-03

- 上一版（TraceFix）：基于 dsh-synapse 会话地图加入人工质检、长期防错规则、推理中文解读与防错记忆。
