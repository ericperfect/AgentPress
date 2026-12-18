<!-- 公众号发布提醒：
1. 封面图：assets/cover-wechat.png（2.35:1）
2. 建议合集：从 Studio 顶部「同步选项」拉取后选择
3. 正文勿放可点击外链；外链放文末纯文本 + 引导后台回复关键词
-->
# 用 AgentPress 搭建纯本地 1:1 多平台创作与草稿终审台

写完一篇技术文章后，真正让人放弃更新的往往不是写作本身，而是接下来 1 小时的机械劳动：给公众号调内联样式、把外链剥成文末纯文本、给知乎单独补 16:9 封面与话题、给小红书裁 3:4 竖图并逐字排查限流禁词，推完草稿箱还得逐个切回平台后台返工改错字。

**AgentPress** 是一套 **GNU GPL-3.0** 开源、纯本地运行的 1:1 多平台创作终审台与草稿箱助手（Chrome MV3 扩展 + 可选 7MB 单文件 Go MCP 桥），无需安装 Python、Node.js 或 Playwright，直接在本机浏览器内跑通完整闭环。

## 核心工作流对比

| 阶段 | 传统手工多端发稿 | AgentPress 本地闭环 |
| :--- | :--- | :--- |
| **一源多端** | 手动复制粘贴改多遍 | 写 1 份源稿，支持本地规则拆分、网页 AI 导入 JSON 或 Harness MCP 直推 |
| **封面与卡片** | 开 Figma / 稿定逐张改字 | 浏览器原生 Canvas 2D，同屏对比 3 套主题，导出双比例封面与 3:4 卡片 |
| **终审与合规** | 推完切多个后台肉眼排雷 | 1:1 仿真版心实时终审，自动拦截小红书禁词、公众号外链与私有隐私词 |
| **多端推草稿** | 逐后台传图填合集/话题 | 一键填入所选草稿箱，物理不含自动发布，最终发表由创作者手动点击 |

## 两种零门槛上手方式

- **独立零环境模式**：在 Chrome `chrome://extensions/` 加载仓库 `extension/` 目录，点击弹窗进入 Studio，在「📝 源稿与导入」贴入源稿即可拆分、对比三套风格并一键填入草稿箱。
- **本地 AI Harness / MCP 模式**：启动 7MB 单文件 `agentpress-bridge serve`（仅监听 `127.0.0.1:9533`），在扩展弹窗开启「本地 MCP 桥接」配对 Token 后，即可在 Codex / Cursor / Antigravity / Claude Code 中使用全部 11 个仅草稿 MCP 工具。

```bash
# 可选：从源码 5 秒编译单文件 Go MCP 桥（需 Go 1.24+；也可直接下载 Releases 二进制）
cd bridge && go build -ldflags="-s -w" -o ../dist/agentpress-bridge . && cd ..
./dist/agentpress-bridge serve
```

---

**参考地址（纯文本，可复制浏览器打开）**

- AgentPress 开源仓库：`https://github.com/ericperfect/AgentPress`

> 本文由 **AgentPress** 示例工作流生成（GPL-3.0 开源，创作者产出 100% 归本人所有）。
> 仓库地址可在公众号后台回复 **`GitHub`** 获取直达链接。
