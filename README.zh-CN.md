<div align="center">

# AgentPress

**专为 AI Agent 打造的多平台自动化发文引擎（MCP + Agent Skill + Chrome 扩展）**

<p>接入 Codex / Cursor / Claude Code / Antigravity / Gemini CLI / WorkBuddy 等任意本地 Agent / Harness，让 AI 全自动帮你完成多平台改写、封面与 3:4 卡片出图、红线隐私质检，并把封面、话题、合集一键同步到公众号、知乎、小红书等多个平台草稿箱，确认即发（100% 本地运行、不传 Cookie、物理防误发；也支持零命令行纯浏览器独立使用）。</p>

[![Chrome Web Store](https://img.shields.io/badge/Chrome_Web_Store-一键安装扩展-4285F4?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/jbmdbnlhddkagfbdmjkdeldhphppgmdj)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-22d3ee.svg)](LICENSE)
[![Agent & MCP Ready](https://img.shields.io/badge/Agent%20%2F%20MCP-Streamable_HTTP_7MB_Go-0ea5e9.svg)](#模式一本地-ai-agent--harness-直连mcp--skill推荐)
[![Zero Python/Node](https://img.shields.io/badge/Runtime-0_Python_%7C_0_Node-00f0b5.svg)](#快速开始)
[![Extensible Platforms](https://img.shields.io/badge/Platforms-WeChat_%7C_Zhihu_%7C_XHS_%2B_Extensible-6366f1.svg)](#可扩展多平台架构)

[Chrome 应用商店一键安装](https://chromewebstore.google.com/detail/jbmdbnlhddkagfbdmjkdeldhphppgmdj) · [简体中文](README.zh-CN.md) · [English](README.md) · [隐私政策](PRIVACY.md)

<br/>

![AgentPress v0.2 架构图](docs/workflow-architecture.png)

</div>

---

## 为什么做 AgentPress？

写完一篇技术文章后，真正让人放弃更新的往往不是写作本身，而是写完之后长达 1 小时的机械劳动，以及**推完草稿箱之后还要逐个切回平台后台检查、发现一处错字就得重推一遍的返工循环**：

- **微信公众号（个人未认证订阅号）**：正文不能点外链、暗黑表头易反色、每次还要手补 2.35:1 封面、摘要、原创与合集；
- **知乎专栏**：读者偏好理性对比与可点击外链，但普通同步插件往往漏掉 16:9 封面、专栏与最多 3 个真实话题；
- **小红书图文**：标题硬上限 20 字、出现任意网址或站外导流词即限流、还要把长文切成风格统一的 3:4 竖版信息卡并在原生 `target=image` 页勾选内容设置；
- **隐私与账号安全**：手写或用爬虫脚本发稿，稍不注意就会漏出本机路径/公司隐私词，或因逆向接口/盲目自动点发踩到平台风控红线。

**AgentPress** 直接把多平台内容生产变成 **AI Agent 原生可驱动的本地流水线**：
1. **AI Agent / Harness 原生驱动（MCP 内置技能 + 可选外部 Skill 两层配合）**：~7MB 单文件 Go MCP 桥直接内嵌 `initialize.instructions` 总控指引与 `press_read_skill` 按需读规范工具（**12 个仅草稿 MCP 工具**）——用户只需商店装扩展 + 下一个单文件桥，**不用克隆仓库也不用额外装 Skill 文件**，Codex / Cursor / Claude Code / Antigravity / Gemini CLI / WorkBuddy 在任意目录都能开箱读懂全套红线、卡片 Schema 并全自动跑完 5 步；仓库亦附带可选 [SKILL.md](.agents/skills/content-publish/SKILL.md) 供进阶强化触发；
2. **多平台全自动出图与全选项落位（附带本地预览确认）**：内置浏览器原生 Canvas 2D 渲染引擎，零依赖生成双比例封面与 6 种 3:4 卡片（含产品实拍/架构图展示卡 `showcase`），支持正文插图映射透传与公众号自适应缩放预览，同步补齐公众号封面/摘要/原创/合集、知乎 OSS 封面/表格/专栏/3 话题、小红书原生多图与蓝标 `#话题`，推前可在浏览器同屏挑风格、扫一眼确认不返工；
3. **100% 本地安全闭环 + 零环境独立可用**：物理移除所有自动公开发布能力，Cookie、草稿与私有隐私词永不出本机；即使不用本地 Agent，单独装 Chrome 扩展也能靠内置规则拆分或复制提示词配合任意网页大模型独立完成全流程。

---

## 核心特性

- **AI Agent 原生工作流（12 个仅草稿 MCP 工具 + 内置嵌入式 Skill）**：
  - **第一层（内置在 MCP 中，零额外安装开箱即用）**：Go 桥在 MCP `initialize` 握手自带标准 5 步调用指引，并提供纯本地秒回工具 `press_read_skill(topic)`（`workflow` / `platforms` / `cards` / `all`），任何客户端连上即可按需读取平台红线与 6 种卡片协议；
  - **第二层（可选外部总控 Skill）**：仓库同时提供 [`.agents/skills/content-publish/SKILL.md`](.agents/skills/content-publish/SKILL.md) 与 [AGENTS.md](AGENTS.md)，可按需安装到全局 skills 目录进一步提升触发稳定性；
  - Agent 可自动探查登录态、拉取后台真实合集/专栏/活动、多端改写、跑全字段红线质检、推入浏览器供你确认，确认后通过 `press_sync_studio_draft` 直接触发浏览器导出高清封面与卡片并一键同步多平台草稿箱。
- **一源多端自动适配（兼容网页 AI 与零模型规则拆分）**：
  - 只需提供 **1 份唯一源稿 Markdown**，自由勾选目标平台；
  - 无本地 Agent 时，支持浏览器纯前端规则拆分，或一键「复制 AI 改写提示词」发给任意网页大模型再导入 JSON（模板见 [prompts/multi-platform-adapt.md](prompts/multi-platform-adapt.md)）。
- **三套视觉主题 + 浏览器原生 Canvas 2D 出图**：
  - 内置 **赛博暗黑（Linear / Vercel 风格）**、**极简苹果白（Apple Keynote 风格）**、**暖调杂志风（Editorial 风格）**，也支持 Agent 透传自定义配色、自定义实拍/架构图与自定义公众号 HTML；
  - 零 Playwright 依赖，直接导出 2.35:1 公众号封面（`1800×766`）、16:9 知乎封面（`1600×900`）与 6 种 3:4 竖版卡片（`1080×1440`，含 `showcase` 实拍/架构展示卡）。
- **实时红线与本地隐私硬拦截 + 推前快速预览**：
  - 全字段拦截小红书网址/导流禁词与超 20 字标题、公众号正文外链、本机绝对路径、密钥特征及本地私有隐私词表；
  - 附带微信 390px / 知乎 690px / 小红书卡片轮播实时预览，推前改字一眼定稿，省去推完切后台返工。

---

## 快速开始

### 模式一：本地 AI Agent / Harness 直连（MCP + Skill，推荐）

适用于 **Codex / Gemini CLI / WorkBuddy / Antigravity / Cursor / Claude Code**，通过标准 Streamable HTTP MCP (`http://127.0.0.1:9533/mcp`) 让本地 Agent 端到端自动改写、出图、质检并一键填入多平台草稿箱。

**第一步：加载 Chrome 扩展并启动 ~7MB 单文件 Go 桥（零 Python / 零 Node）**

1. 安装 Chrome 扩展（二选一）：
   - **推荐（Chrome 应用商店一键安装 & 自动静默更新）**：直接前往 **[Chrome Web Store](https://chromewebstore.google.com/detail/jbmdbnlhddkagfbdmjkdeldhphppgmdj)** 点击「添加至 Chrome」；
   - **离线 / 手动加载**：从 [GitHub Releases](https://github.com/ericperfect/AgentPress/releases) 下载 `agentpress-extension-v0.2.2.zip` 解压到任意文件夹（或 `git clone` 本仓库），在 Chrome `chrome://extensions/` 开启「开发者模式」→「加载已解压的扩展程序」选择解压目录（或 `extension/`）；
2. 启动单文件 Go 桥（二选一；**长期使用推荐直接运行 `install` 注册用户级开机自启，无需管理员权限且 Windows 无黑框**）：
   - **方式 A（推荐，直接下载预编译单文件，放任意目录即可运行）**：
     前往 [GitHub Releases](https://github.com/ericperfect/AgentPress/releases) 下载对应系统的单文件，**存到桌面 / 下载目录 / `~/bin` 等任意固定位置即可（无需放进源码目录，配置自动保存在 `~/.agentpress/config.json`）**：
     - **Windows**：下载 `agentpress-bridge-windows-amd64.exe` → 临时体验**直接双击运行**；**推荐开机无黑框常驻**，在终端运行一次 `.\agentpress-bridge-windows-amd64.exe install`（卸载用 `uninstall`）；
     - **macOS (Apple Silicon / Intel)**：下载 `agentpress-bridge-darwin-arm64`（或 `amd64`）→ `chmod +x ./agentpress-bridge-darwin-arm64 && ./agentpress-bridge-darwin-arm64 install`（注册 `LaunchAgents` 常驻，前台调试用 `serve`）；
     - **Linux**：下载 `agentpress-bridge-linux-amd64` → `chmod +x ./agentpress-bridge-linux-amd64 && ./agentpress-bridge-linux-amd64 install`（注册 `systemd --user` 常驻，前台调试用 `serve`）。
   - **方式 B（从源码 5 秒编译，需 Go 1.24+）**：
     ```powershell
     # Windows (PowerShell)
     cd bridge; go build -ldflags="-s -w" -o ..\dist\agentpress-bridge.exe .; cd ..
     .\dist\agentpress-bridge.exe install   # 注册无黑框开机自启并立即后台运行（前台调试用 serve）

     # macOS / Linux
     # cd bridge && go build -ldflags="-s -w" -o ../dist/agentpress-bridge . && cd ..
     # ./dist/agentpress-bridge install
     ```
     > 仅监听本机回环 `127.0.0.1:9533`。首次启动会在 `~/.agentpress/config.json` 自动生成随机配对 Token；如需更换端口或对齐扩展既有 Token，传 `--port <新端口> --token <Token>` 均会自动持久化记住；常用运维子命令：`install`（注册开机自启并启动）/ `uninstall`（卸载并停止）/ `stop`（停止后台）/ `doctor`（健康体检）/ `token`（查看配对 JSON）。

**第二步：与 Chrome 扩展配对并接入你的 Agent**

1. 在 Chrome 的 AgentPress 扩展弹窗开启 **「本地 MCP 桥接」**，粘贴终端输出的配对 Token 并点 **「保存并重连」**（顶部状态灯变绿 `MCP 已连`）；
2. 点击弹窗里的 **「复制 MCP JSON 配置」**，按你的 AI 客户端格式填入配置：

<details>
<summary><strong>Antigravity / Cursor / WorkBuddy（Standard MCP JSON）</strong></summary>

```json
{
  "mcpServers": {
    "agentpress": {
      "url": "http://127.0.0.1:9533/mcp",
      "headers": {
        "Authorization": "Bearer ap_your_local_token"
      }
    }
  }
}
```
</details>

<details>
<summary><strong>Codex CLI（~/.codex/config.toml）</strong></summary>

```toml
[mcp_servers.agentpress]
url = "http://127.0.0.1:9533/mcp"
http_headers = { Authorization = "Bearer ap_your_local_token" }
```
</details>

<details>
<summary><strong>Claude Code（CLI 一行接入）</strong></summary>

```bash
claude mcp add --transport http agentpress http://127.0.0.1:9533/mcp \
  --header "Authorization: Bearer ap_your_local_token"
```
</details>

<details>
<summary><strong>Gemini CLI（~/.gemini/settings.json）</strong></summary>

```json
{
  "mcpServers": {
    "agentpress": {
      "httpUrl": "http://127.0.0.1:9533/mcp",
      "headers": {
        "Authorization": "Bearer ap_your_local_token"
      }
    }
  }
}
```
</details>

**第三步：一句话交给 Agent 全自动执行（零额外 Skill 安装）**

连上 MCP 后，Agent 在握手阶段即可读到标准总控指引并按需调用 `press_read_skill`：
`press_status` & `press_list_options` → 按需 `press_read_skill` → 多平台改写 → `press_check_compliance` → `press_open_studio`（静默推入浏览器供你预览确认）→ **经你明确确认后** `press_sync_studio_draft` 一键把封面、卡片、话题与合集填入所选平台草稿箱（也可额外安装 [`.agents/skills/content-publish/SKILL.md`](.agents/skills/content-publish/SKILL.md) 增强触发）。

### 模式二：纯浏览器零环境独立模式（适合非开发者 / 网页大模型）

无需运行任何命令行或本地桥：
1. 在 **[Chrome 应用商店](https://chromewebstore.google.com/detail/jbmdbnlhddkagfbdmjkdeldhphppgmdj)** 安装扩展（或手动加载 Releases 压缩包）后，点击工具栏 **AgentPress** 图标 → **「🎨 打开多平台创作工作台」**；
2. 在 **「📝 源稿与导入」** 贴入你的 1 份源稿 → 点 **「按规则生成多端草稿」**，或点 **「复制 AI 改写提示词」** 发给任意网页大模型后再点 **「导入 JSON 并预览」**；
3. 挑定视觉风格并确认质检绿灯 → 点 **「一键填入草稿箱 →」** 勾选目标平台即可。

更多配置、Token 管理与打包说明见 [docs/EXTENSION_SETUP.md](docs/EXTENSION_SETUP.md)。

---

## 可扩展多平台架构

AgentPress 底层采用模块化注册架构，**不将平台数量写死**。当前内置 **微信公众号（`weixin`）、知乎专栏（`zhihu`）、小红书图文（`xiaohongshu`）**，接入掘金、CSDN、X、今日头条等新平台只需 4 步：

1. 在 [extension/core/platforms.js](extension/core/platforms.js) 注册平台元数据与提示词适配规范；
2. 新增 `extension/adapters/<platform>.js` 实现仅草稿适配器（严禁自动发布），并在 [extension/adapters/registry.js](extension/adapters/registry.js) 注册；
3. 在 [extension/studio/studio.js](extension/studio/studio.js)（`executeDraftSyncForPlatforms`）补充该平台的 Studio 草稿同步分支；
4. 在 [extension/manifest.json](extension/manifest.json) 补充该平台最小域名权限，并在 [bridge/tools.go](bridge/tools.go) 暴露草稿工具。

---

## 安全与隐私设计

| 维度 | 常见爬虫 / 第三方云排版 | AgentPress |
| :--- | :--- | :--- |
| **运行位置与数据归属** | 账号密码或草稿经第三方云端 | **100% 本机浏览器 + `127.0.0.1` 回环**，零远端服务器 |
| **本地认证防御** | 监听 `0.0.0.0` 或无 Origin 校验 | `/mcp` 强制 `Bearer Token`；`/ws` 校验 Token 并拒绝任何非 `chrome-extension://` 网页 Origin（防 CSWSH） |
| **扩展权限范围** | 申请 `<all_urls>` 全局读写权限 | 严格最小 `host_permissions`，仅限已接入的创作者平台域名 |
| **防误发与风控底线** | 逆向加密接口或提供无人值守自动发布 | **物理移除所有自动发布逻辑**；小红书采用真实页面确定性填表（0 额外模型 Token） |

详细隐私声明见 [PRIVACY.md](PRIVACY.md)。

---

## 仓库目录结构

```text
AgentPress/
├── AGENTS.md                            # AI 常驻规则：安全边界、多平台红线与开发约定
├── .agents/skills/content-publish/      # AI Agent 完整执行 Skill（Codex/Gemini/WorkBuddy/Antigravity/Cursor 通用）
│   ├── SKILL.md                         # 两种模式用法、11 个 MCP 工具、5 步执行 SOP 与平台扩展指南
│   └── references/cards-schema.md       # 一源多端 JSON 协议与 6 种 3:4 卡片版式速查
├── prompts/
│   └── multi-platform-adapt.md          # 独立可复制的多平台适配提示词模板（与 Studio 内置一致）
├── extension/                           # Chrome MV3 扩展（零外部框架依赖，加载即用）
│   ├── manifest.json                    # 最小权限清单
│   ├── core/                            # 纯 JS 核心引擎（platforms / splitter / themes / markdown / renderer / compliance）
│   ├── adapters/                        # 可扩展仅草稿平台适配器 + registry.js 注册表
│   ├── content/xhs_automator.js         # 小红书原生图文页确定性填表器（fill_only 填完滚至底部待人工确认）
│   ├── background/service_worker.js     # 本地 WS 桥接客户端 + 50 条本地审计日志
│   ├── popup/                           # 扩展弹窗（开预览台、MCP 开关、一键复制 MCP JSON、登录态体检）
│   └── studio/                          # 1:1 多平台终审台（源稿与导入 + 三风格对比 + 各平台实时编辑预览）
├── bridge/                              # 独立 Go 单文件 Streamable-HTTP MCP 桥（仅 1 个 gorilla/websocket 依赖）
├── docs/                                # 安装指南、隐私政策与架构图
└── scripts/                             # 扩展 MV3 校验打包（pack_extension.py）与开源周刊自荐辅助脚本
```

---

## 开源协议与创作者产出豁免

- 代码采用 **[GNU GPL-3.0](LICENSE)** 开源协议，鼓励社区透明改进与共享扩展，防止闭源换壳售卖。
- **创作者产出 100% 豁免（不传染）**：你使用 AgentPress 生成、预览、导出的文章、封面图、3:4 卡片与草稿完全归你本人所有，不受 GPL 传染。

---

## 作者与交流

- 配套个人本地 AI 记忆底座：[MirrorBrain](https://github.com/ericperfect/MirrorBrain)（基于 Obsidian + MCP 的个人 AI 镜像大脑）。
- 如果 AgentPress 帮你省下了重复排版、切图与多后台返工的时间，欢迎点一个 Star ⭐ 或提 Issue / PR 一起扩展更多平台适配器与卡片版式。
- 更多 AI 技术实战、独立造物与工程思考，欢迎关注作者个人自媒体（公众号 / 知乎 / 小红书同名）：**「硅基镜像埃里克」**。
