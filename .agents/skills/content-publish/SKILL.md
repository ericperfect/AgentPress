---
name: content-publish
description: >-
  End-to-end multi-platform content adaptation, 1:1 local Studio review, compliance
  gating, and draft-only synchronization SOP for AgentPress (Chrome MV3 Extension +
  optional 7MB Go Streamable HTTP MCP bridge). Use this skill whenever the user wants
  to adapt one source Markdown draft for multiple platforms (WeChat Official Account,
  Zhihu, Xiaohongshu, and future extensible platforms), preview 3 visual styles and
  1:1 layouts in AgentPress Studio (`press_open_studio`), run privacy/compliance checks
  (`press_check_compliance`), or safely populate platform draft boxes via AgentPress MCP.
---

# AgentPress 多平台内容创作与 1:1 终审 SOP (`content-publish`)

本 Skill 定义了 **AgentPress**（GPL-3.0 开源、纯本地、零 Python/Node 依赖的多平台创作终审台与草稿助手）的完整工具用法与执行规范。执行时默认遵守仓库根目录 [AGENTS.md](../../../AGENTS.md) 中的写作、隐私与安全边界。

> **核心原则（一源多端 · 可扩展 · 物理只存草稿）**：
> 1. 只需维护 **1 份唯一源稿（Source Markdown）**，按所选目标平台差异化适配（当前内置微信公众号、知乎专栏、小红书图文，底层采用可扩展平台注册架构以兼容后续更多平台）。
> 2. **先终审后填草稿**：所有成稿先推送至本机 Chrome 的 **AgentPress Studio 1:1 预览台** 供作者挑风格、微调并确认；**未经作者明确同意，严禁调用任何平台草稿箱写入工具，也严禁执行 `git push`**。
> 3. **物理无自动发布**：AgentPress 所有平台适配器均止步于草稿箱或填完留页确认，最终公开发布始终由创作者本人点击。

---

## 一、两种使用方式速览

### 方式 A：本地 Harness / AI 客户端 MCP 直连模式（推荐进阶）

适用于 **Codex / Gemini CLI / WorkBuddy / Antigravity / Cursor / Claude Code** 等支持 MCP 的客户端：

1. 获取并启动 ~7MB 单文件 Go 桥接程序（仅监听 `127.0.0.1:9533`，零 Python / 零 Node 依赖）：
   - **直接下载（推荐）**：从 GitHub Releases 下载对应平台的单文件（Windows `agentpress-bridge-windows-amd64.exe` / macOS `agentpress-bridge-darwin-arm64` / Linux `agentpress-bridge-linux-amd64`），**存到本机任意固定目录即可运行**（支持 `install` 注册零管理员权限的用户级后台自启、Windows 无黑框常驻，`uninstall` 一键卸载；配置存在 `~/.agentpress/config.json`）；
   - **或源码编译（Go 1.24+）**：
   ```powershell
   # macOS/Linux 输出 ../dist/agentpress-bridge
   cd bridge; go build -ldflags="-s -w" -o ..\dist\agentpress-bridge.exe .; cd ..
   .\dist\agentpress-bridge.exe serve
   ```
   > 首次启动会在 `~/.agentpress/config.json` 自动生成随机配对 Token；若浏览器扩展弹窗已有旧 Token，也可传 `--token <Token>` 单源对齐并自动保存。
2. 在 Chrome 加载 `extension/` 扩展 → 点击工具栏 AgentPress 图标 → 开启「本地 MCP 桥接」并填入终端输出的配对 Token → 点击 **「保存并重连」** → 点击 **「复制 MCP JSON 配置」**，粘贴到你的 AI 客户端即可连接 `http://127.0.0.1:9533/mcp`（Bearer Token 鉴权；Codex / Claude Code / Gemini CLI 片段见 [docs/EXTENSION_SETUP.md](../../../docs/EXTENSION_SETUP.md)）。
3. 之后在 AI 客户端直接执行下方「二、MCP 标准 5 步工作流」。
   - **配置边界说明**：品牌信息、头像与私有隐私屏蔽词统一维护在浏览器 Studio 顶部 **「⚙️ 品牌」**（存于 `chrome.storage.local`）；Chrome 扩展与 Go 桥不读取仓库内的 `templates/brand/brand.json` 或 `.privacy-blocklist.txt`。

### 方式 B：浏览器独立零环境模式（适合非开发者 / 网页大模型）

无需运行任何本地程序或命令行：

1. 在 Chrome 加载 `extension/` 扩展，点击弹窗 **「🎨 打开 1:1 多平台创作预览台」**；
2. 在 **「📝 源稿与导入」** 页签粘贴 1 份唯一源稿，勾选目标平台：
   - **本地规则模式**：点击 **「按规则生成多端草稿」**，由浏览器纯 JS 规则引擎拆出各平台草稿与 3:4 卡片并自动跳转预览；
   - **AI 改写模式**：点击 **「复制 AI 改写提示词」**（对应模板见 [prompts/multi-platform-adapt.md](../../../prompts/multi-platform-adapt.md)），发给 DeepSeek / ChatGPT / Gemini / 豆包 / Claude，把返回的 `json` 代码块贴回右侧 **「导入 JSON 并预览」**；
3. 切到 **「🎨 三风格对比」** 挑定视觉主题（赛博暗黑 / 极简苹果白 / 暖调杂志风），在各平台 1:1 预览框微调并确认质检绿灯；
4. 点击右上角 **「一键填入草稿箱 →」** 勾选本次目标平台填入，最后进入各平台后台点击发布。

---

## 二、AgentPress MCP 全部 12 个工具清单（仅草稿 / 填表模式，内置嵌入式 Skill）

> **两层 Skill 配合**：核心 5 步 SOP、三平台红线与 6 种卡片协议已通过 `//go:embed` 内置在 Go MCP 桥（握手 `initialize.instructions` + 工具 `press_read_skill`），客户端即使未安装本外部 Skill 文件也可开箱按需读取；本文件作为外部总控 Skill 可选装入客户端以强化流程触发。

| MCP 工具名 | 用途说明 |
| :--- | :--- |
| `press_read_skill` | 按需读取内置于 MCP 桥的完整规范文档（`workflow` / `platforms` / `cards` / `all`），纯本地秒回，不依赖扩展转发 |
| `press_status` | 检查 Chrome 扩展连接状态、已注册目标平台清单（`registeredPlatforms`）及实时登录态 |
| `press_list_options` | 实时拉取各已登录平台后台真实选项（公众号合集、知乎专栏、小红书合集与关联活动等；传 `platform="all"` 或指定平台 ID） |
| `press_check_compliance` | 执行多平台合规红线与浏览器本地隐私屏蔽词表质检（支持 `cover`、`wechat_digest`、`wechat_html`、`cards`、`extra_blocklist`、`target_platforms` 与扩展 `platforms` 映射） |
| `press_open_studio` | 将「一源多端」完整 JSON 推入本机 Chrome 的 AgentPress Studio，并自动切到三风格对比与 1:1 终审界面 |
| `press_get_studio_draft` | 读取作者在 Studio 中挑定主题与微调后的最新终稿 JSON（含 `themeId`、封面、文案与卡片） |
| `press_sync_studio_draft` | **推荐第 5 步一键入口**：直接调用 Studio 原生 Canvas 2D 导出当前终稿的高清 2.35:1/16:9 封面与全部 3:4 卡片 PNG，并按 `platforms`（如 `["weixin","zhihu","xiaohongshu"]`）仅填入所选平台草稿箱，无需本地先落盘图片（必须获作者明确同意后调用） |
| `wechat_save_draft` | 编译真内联品牌样式并保存至微信公众号草稿箱（含 2.35:1 封面、摘要、原创、合集、留言、赞赏及 `app_msg_id` 更新） |
| `wechat_set_keyword_reply` | 配置微信公众号关键词自动回复（默认半匹配，用于未认证个人号承接外部仓库地址） |
| `wechat_open_editor` | 在 Chrome 打开指定公众号草稿编辑页，便于手机 2 秒扫码发表 |
| `zhihu_save_draft` | 同步至知乎专栏草稿箱（含 16:9 封面、自动检索绑定最多 **3 个**话题、专栏、创作声明与投稿问题） |
| `xhs_fill_note` | 打开小红书原生多图页（`target=image`），注入本地 `image_paths` PNG 卡片、≤20 字标题、纯净正文、真实 `#话题` 与内容设置；仅 `fill_only` 模式（尊重页面 closed Shadow DOM 边界，填完滚至底部待人工一键点击「暂存离开」或「发布」）；无本地图片文件时请改用 `press_sync_studio_draft` |

---

## 三、AI Agent 标准 5 步执行 SOP（MCP 模式）

当用户要求“把这篇源稿适配并准备发到多个平台”时，严格按以下 5 步执行：

### 第 1 步：探查已注册平台与后台真实选项
调用 `press_status` 和 `press_list_options(platform="all")`，确认：
- 当前扩展已注册哪些平台（如 `weixin` / `zhihu` / `xiaohongshu` 及后续扩展平台）；
- 哪些平台处于已登录状态；
- 后台真实存在的合集、专栏和关联活动名称（避免胡编不存在的选项名）。

### 第 2 步：按题材选择目标平台并做「一源多端」改写
根据源稿题材自动决定 `targetPlatforms`（若用户指定了目标平台，以用户为准）：
- **开源项目发布 / 技术实战 / 工具评测**：默认全选已注册核心平台（如 `["weixin", "zhihu", "xiaohongshu"]`）；
- **个人感想 / 随笔杂谈**：默认跳过知乎（如 `["weixin", "xiaohongshu"]`）。

按各平台差异化规范生成统一 JSON（完整卡片字段见 [references/cards-schema.md](./references/cards-schema.md)）：
- **微信公众号 (`wechat`)**：1500–2300 字，前 300 字直入痛点/结论/对比表；**正文严禁可点击外链**（外链收束文末纯文本 + 引导后台回复关键词）；附 ≤54 字 `digest`；
- **知乎专栏 (`zhihu`)**：保留完整可点击 GitHub / 文档外链，强化「为什么不用现有方案」「架构权衡对比表」与踩坑复盘；附 **最多 3 个**精准 `topics`（知乎平台硬上限）；
- **小红书图文 (`xhs`)**：**零网址、零域名、零站外导流禁词**（标题/正文/标签/卡片全覆盖）；`title` 严格 **≤20 字**；正文 200–450 字 + 5–8 个精准 `tags`；生成 4–6 张 3:4 卡片结构 JSON（`cover` / `compare` / `bullets` / `code` / `ending`）；
- **可扩展平台 (`platforms`)**：若目标包含后续新增平台，写入顶层 `platforms["<platform_id>"]`。

### 第 3 步：强制红线与隐私质检
调用 `press_check_compliance`（传入 `target_platforms`、`cover`、`wechat_*`、`zhihu_*`、`xhs_*` 及 `cards`），确认返回 `passed: true` 且 `errorCount === 0`。若存在任意 `ERROR`（如小红书标题超 20 字、包含网址/禁词、公众号正文含可点击外链、封面或卡片命中本机路径/密钥/私有隐私词表），必须先修复并重检通过。

### 第 4 步：推入 AgentPress Studio 供作者 1:1 终审（此步不写入外部平台）
调用 `press_open_studio`，传入完整的 `{ sourceMarkdown, targetPlatforms, themeId, customTheme, cover, wechat, zhihu, xhs, asset_paths, platforms }`：
- **不强制绑定内置 3 套风格（支持 4 种直通透传）**：
  1. **自定义图片直通**：可在 `cover` 传 `wechat_image_path` / `zhihu_image_path`（本机绝对路径，Go 桥自动编码）或 `wechatImage` / `zhihuImage`（DataURL），在 `xhs` 传 `image_paths` / `customImages`（实拍、AI 生图、架构图等原图直通预览与填表，不套模板重画）；
  2. **正文插图映射直通**：若公众号/知乎 Markdown 正文中含本地相对路径插图（如 `![架构图](assets/arch.png)`），传 `asset_paths: { "assets/arch.png": "<本机绝对路径>" }`，Go 桥自动编码供 Studio 1:1 预览显示，并在点击「一键填入草稿箱」或 `press_sync_studio_draft` 时自动上传替换到微信 CDN / 知乎 OSS；
  3. **自定义配色主题**：传 `themeId: "custom"` + `customTheme: { name, isDark, bg, surface, accent, accent2, text, canvas, wechat }`，预览台会并排展示自定义风格卡片；
  4. **自定义公众号 HTML**：在 `wechat` 传 `content_html` 时，预览台与推送草稿箱直接原样透传你的内联 HTML 样式。
- Chrome 会自动弹出或聚焦 AgentPress Studio 并跳转到 **「🎨 三风格对比」**；
- 提示作者在浏览器内挑定视觉主题（或核对自定义素材/HTML）、检查各平台 1:1 预览并随手微调；
- **停在这里等待作者明确指令**，切勿擅自推草稿箱。

### 第 5 步：获作者明确确认后，仅填入所选平台草稿箱
只有当作者明确回复「确认推送草稿箱 / 推给 XX 平台」时才执行：
1. **标准闭环（推荐，使用 Studio 内置 Canvas 封面与 3:4 卡片，无需落盘 PNG）**：
   - 直接调用 **`press_sync_studio_draft(platforms=[...])`**（如 `["weixin", "zhihu", "xiaohongshu"]`）。Studio 会自动以作者当前挑定的 `themeId` 与最新微调文本实时导出 2.35:1/16:9 封面与全部 3:4 PNG，并依次安全写入所选平台草稿箱；
2. **进阶直调（当你手头已有本地自定义 PNG 文件路径时）**：
   - 先调用 `press_get_studio_draft` 同步作者微调后的文本，再按确认平台分别调用 `wechat_save_draft`（传 `cover_path`）、`zhihu_save_draft`（传 `cover_path`）、`xhs_fill_note`（必须传非空本机 `image_paths`）；
3. 汇报每个平台的草稿箱直达编辑链接与结果摘要，由作者最后人工核对点击发布。

---

## 四、如何为 AgentPress 扩展新平台

AgentPress 采用模块化注册架构，接入掘金、CSDN、X、今日头条等新平台只需 4 步：

1. **声明平台元数据**：在 `extension/core/platforms.js` 的 `BUILT_IN_PLATFORMS`（或调用 `registerPlatform()`）注册 `{ id, draftKey, name, shortName, icon, loginUrl, draftMethod, mcpTool, syncDescription, promptRules }`；
2. **实现仅草稿适配器**：新增 `extension/adapters/<id>.js` 实现 `checkAuth()`、`listOptions()` 与草稿保存/填表方法（严禁包含自动发布），并在 `extension/adapters/registry.js` 调用 `registerAdapter("<id>", adapter)`；
3. **接入 Studio 草稿同步分支**：在 `extension/studio/studio.js` 的 `executeDraftSyncForPlatforms()` 补充该平台的草稿保存分支；
4. **按需更新权限与 MCP 工具**：在 `extension/manifest.json` 仅补充该平台最小 `host_permissions`，并在 `bridge/tools.go` 暴露对应的 `*_save_draft` / `*_fill_*` 工具。

Studio 的「源稿与导入」目标平台勾选栏、提示词生成器、合规模板与弹窗登录态列表均会自动识别新注册的平台。

---

## 五、可选辅助 CLI 脚本（维护与开源分发）

日常多平台创作与 1:1 终审已完全零 Python 运行在 Chrome 扩展与 Go 桥中；仓库内另保留少量辅助脚本供扩展打包与开源项目周刊自荐：

```powershell
# 校验 MV3 清单与安全红线并打包 Chrome Web Store 发布包
uv run --python 3.11 python scripts/pack_extension.py

# 开源项目自荐演练（阮一峰《科技爱好者周刊》/ HelloGitHub，默认仅演练，加 --confirm 才实际提交）
uv run --python 3.11 python scripts/submit_opensource.py posts/<slug>
```
