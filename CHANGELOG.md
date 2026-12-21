# 更新记录

## 0.6.0 — 2026-12-21

- 改名：TraceFix / `dsh-synapse` → **知错 · Errata** / `dsh-errata`。路由 `/synapse/` → `/errata/`，localStorage 前缀 `dsh-synapse:*` → `dsh-errata:*`，数据目录 `$DSH_HOME/synapse/` → `$DSH_HOME/errata/`（首次启动自动迁移，成功后清理旧目录；旧版 profile 需先 `remove dsh-synapse` 再 `add` 新目录）。
- 安全：`/errata/api` 增加 `Origin` / `Sec-Fetch-Site` 跨站校验；`trustedHosts` 支持 `host:port` 精确匹配与裸主机名通配，并接受 `[::1]` 与 `127.0.0.0/8`；校验 `dshSessionId` 不能逃出会话日志目录；`tool/result.error.reason` 正常展示。
- 修复：已关闭会话的复测结果一直 `pending`；`syncSessions` 新建的线程缺少投影回放导致地图没有卡片；`errata:fork-session` 失败回包缺少 `requestId` 导致 RPC 空等 20 秒；分支草稿在发送失败后重试会重复 fork；“正在回复”匹配不再依赖浏览器时钟；迟到的 `map-ready` 不会重新打开已关闭的地图；消息只接受来自地图 iframe / 父窗口的 `postMessage`；流式回复按帧合并；预览截断不再切开 emoji 代理对；`readJson` 拒绝非对象 JSON；锁文件同 PID 过期判定与陈旧锁抢占竞态；启动时遇写锁不再让整个 store 失败；迁移复制路径改为临时文件 + rename。
- 文档：README 按 agent-workshop 版式重写并新增「从旧版 TraceFix 迁移」；`docs/architecture.md` 更新请求校验与 fork 归属说明；CI 增加 Node 24 矩阵；`prepare` 改用 npm。
- 测试：新增迁移、请求校验、同步投影、关闭日志复测等用例，共 292 项。

## 0.5.13 — 2026-12-03

- 上一版（TraceFix）：基于 dsh-synapse 会话地图加入人工质检、长期防错规则、推理中文解读与防错记忆。
