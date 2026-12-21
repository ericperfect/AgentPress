# AGENTS.md — AgentPress 仓库协作与开发规范

本仓库是 **AgentPress**（GNU GPL-3.0 开源、纯本地运行的 AI Agent 多平台发文引擎：Chrome MV3 扩展 + ~7MB 单文件 Go Streamable HTTP MCP 桥）。任何在本仓库内开发代码、维护文档或测试发稿流程的 AI 助手，均须遵守以下规范。

---

## 一、产品边界与安全铁律（不可逾越）

1. **物理仅存草稿 / 填表（Draft-Only / Fill-Only）**：
   - 代码库物理上**绝不包含任何自动公开发布按钮、API 或 MCP 工具**。所有平台适配器必须止步于草稿箱或填完留页待人工确认，最终公开发布始终由创作者本人点击。
2. **先终审确认、再外发**：
   - 使用 MCP 发稿时，必须先经 `press_open_studio` 预览确认；**未经用户明确指令，严禁调用任何草稿箱写入工具（`press_sync_studio_draft` / `wechat_save_draft` / `zhihu_save_draft` / `xhs_fill_note`），也严禁擅自 `git push`、发布 Release 或提交外部 Issue**。
3. **最小权限与 100% 本地回环**：
   - Go MCP 桥严格绑定 `127.0.0.1`，`/mcp` 与 `/shutdown` 强制 `Authorization: Bearer <token>`，`/ws` 校验 Token 并拒绝非 `chrome-extension://` Origin（防 CSWSH）；
   - Chrome 扩展 `host_permissions` 仅声明已接入平台必要域名，严禁申请 `<all_urls>`；Cookie、草稿、头像与私有隐私屏蔽词均存于本机浏览器（`chrome.storage.local`），永不离机。
4. **开源协议与产出免责**：
   - 采用 **GNU GPL-3.0**（附创作者产出物不传染声明：用户产出的文章、图片与草稿 100% 归用户所有）。

---

## 二、Skill 分层与单一事实来源（SSOT）

AgentPress 的发稿规则采用 **「内厚外薄」两层结构**，避免重复维护与漂移：

- **内层（唯一事实来源）**：[bridge/skills/](bridge/skills/)（`workflow.md` / `platforms.md` / `cards.md`）通过 `//go:embed` 编译进单文件 Go 桥，并经由 MCP `initialize.instructions` 与纯本地工具 `press_read_skill(topic)` 向所有 MCP 客户端直接暴露。**修改平台红线、5 步流程或卡片 Schema 时，统一只改 `bridge/skills/`**（如涉及网页 AI 独立提示词则同步 [prompts/multi-platform-adapt.md](prompts/multi-platform-adapt.md)）。
- **外层（可选极简触发 Skill）**：[.agents/skills/agentpress/SKILL.md](.agents/skills/agentpress/SKILL.md) 仅保留 ~50 行触发铁律与路由步骤，无仓库相对路径依赖，可单独拷贝到全局 Skills 目录搭配插件与 MCP 使用。

---

## 三、可扩展多平台架构（开发新平台 4 步）

当前内置 **微信公众号（`weixin`）、知乎专栏（`zhihu`）、小红书图文（`xiaohongshu`）**，接入掘金、CSDN、X、头条等新平台按以下 4 步扩展：

1. **声明平台元数据**：在 [extension/core/platforms.js](extension/core/platforms.js) 的 `BUILT_IN_PLATFORMS`（或调用 `registerPlatform()`）注册 `{ id, draftKey, name, shortName, icon, loginUrl, draftMethod, mcpTool, syncDescription, promptRules }`；
2. **实现仅草稿适配器**：新增 `extension/adapters/<id>.js` 实现 `checkAuth()`、`listOptions()` 与草稿保存/填表逻辑（严禁自动发布），并在 [extension/adapters/registry.js](extension/adapters/registry.js) 调用 `registerAdapter("<id>", adapter)`；
3. **接入 Studio 同步分支**：在 [extension/studio/studio.js](extension/studio/studio.js) 的 `executeDraftSyncForPlatforms()` 补充该平台的草稿写入分支；
4. **最小权限与 MCP 工具**：在 [extension/manifest.json](extension/manifest.json) 仅补充最小 `host_permissions`，在 [bridge/tools.go](bridge/tools.go) 暴露仅草稿 MCP 工具，并同步更新 [bridge/skills/platforms.md](bridge/skills/platforms.md)。

---

## 四、测试、打包与隐私脱敏约定

- **前端核心单测（Node.js 24+）**：`extension/core/*.js` 保持零外部框架依赖，可直接以 ES Module 运行校验。
- **Go MCP 桥单测（Go 1.24+）**：改动 `bridge/`（含 `bridge/skills/*.md`）后必须执行 `cd bridge && go test -v ./...`，确保安全守卫、「零 publish 工具」与内置 Skill 单测全部通过。
- **Chrome 扩展打包校验**（仅仓库发布维护时使用）：
  ```powershell
  uv run --python 3.11 python scripts/pack_extension.py
  ```
- **严禁泄露私有信息**：严禁在公开仓库提交 `.env`、`.privacy-blocklist.txt`、个人真实姓名、雇主信息、Cookie、配对 Token 或本机绝对路径（`~/.agentpress/config.json` 持久化在用户目录，不在仓库内）。
