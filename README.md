# 知错 · TraceFix

**让 Agent 的错误可见、可改、可复查。**

TraceFix 是面向 DeepSeek Harness 的 Web 端人工质检插件。它把会话、推理和工具调用放到一张地图上，帮助用户找到错误、保存证据、形成防错规则，并验证后续结果。

## 功能

- **会话地图**：浏览、拖动、缩放会话卡片，保留原生追问与分支。
- **过程查看**：读取已保存的推理文本，区分外部工具、本地执行与内部交互。
- **中文解读**：生成简短中文总结与完整译文，可随时切回原文核对。
- **人工标错**：标注回答、推理片段或工具调用，记录原因、期望行为和防错规则。
- **错误集与长期记忆**：用户确认并启用规则后，按工作区或来源会话带入后续任务。
- **纠正与复测**：向模型反馈问题，在独立会话中验证结果，并由用户判定是否通过。

具体操作和边界见 [人工质检指南](docs/human-review.md)。

## 安装

本仓库为私有仓库，访问和安装需要仓库授权。建议 Node.js 24，最低版本为 22.19.0；已在 DeepSeek Harness 0.2.2-rc.5 验证。

在长期保留的目录中运行：

```sh
gh auth login
gh repo clone xiu35909-arch/tracefix
cd tracefix
npm run build
dsh plugin --profile desktop add "link:$(pwd)"
```

macOS 找不到 `dsh` 命令时，最后一步使用：

```sh
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add "link:$(pwd)"
```

完全退出并重新打开 DSH，再进入“会话地图”。命令行 Web 使用者将 `desktop` 改为 `web`。不要删除已链接的本地目录。

本版本通过 GitHub 源码安装，未发布 npm 包。内部插件标识暂沿用 `dsh-synapse`，以兼容已安装的 profile、路由和历史数据。

## 开始使用

1. 打开会话地图并选中工作区，点击回答卡片。
2. 展开“推理过程”或工具记录；需要中文时点击“生成中文总结与译文”。
3. 选中原文片段，点击“标错此推理”或“标错”，填写错误依据。
4. 保存、确认并按需启用防错规则，再执行纠正或回归验证。
5. 需要跨任务应用规则时，在错误集中开启工作区长期记忆。

中文总结与译文会使用原会话模型额度，已保存结果可复用。质检始终以原文为准。长期记忆不会训练模型参数，也不保证以后不再犯错。

## 开发与验证

```sh
npm run build
npm test
```

当前自动测试共 278 项。浏览器验收使用明确标记的模拟推理和模型回复；另有本机 DSH 原生接口兼容性检查，不代替真实模型联调。

- [开发说明](docs/development.md)
- [架构与数据边界](docs/architecture.md)
- [English guide](docs/en/README.md)

## 许可证

[MIT](LICENSE)
