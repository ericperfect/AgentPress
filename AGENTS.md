# AGENTS.md — AgentPress 多平台内容创作与安全协作规范

本仓库是 **AgentPress**（GPL-3.0 开源、纯本地运行的 1:1 多平台创作终审台、Chrome MV3 扩展与 7MB 单文件 Go Streamable HTTP MCP 桥）。任何在此仓库协助开发、改写、出图或操作 MCP 工具的 AI 助手（Codex / Gemini CLI / WorkBuddy / Antigravity / Cursor / Claude Code 等），均须严格遵守以下规范。

---

## 一、产品边界与安全铁律（不可逾越）

1. **物理仅存草稿 / 填表（Draft-Only / Fill-Only）**：
   - AgentPress 物理上**不包含任何自动公开发布按钮、API 或开关**。所有平台适配器必须止步于草稿箱或预填完成的待确认页面，最终发布动作始终由创作者本人点击。
2. **先终审验收、再外发**：
   - 使用 MCP 时，优先通过 `press_open_studio` 将多平台稿件推入浏览器 1:1 终审台供作者视觉核验与挑定风格；
   - **未经作者明确指令，严禁调用任何草稿箱写入工具（`press_sync_studio_draft` / `wechat_save_draft` / `zhihu_save_draft` / `xhs_fill_note`），也严禁主动执行 `git push` 或提交第三方公开 Issue**。
3. **最小权限与 100% 本地回环**：
   - 本地 MCP 桥严格绑定 `127.0.0.1`、`/mcp` 强制 `Authorization: Bearer <token>`，`/ws` 校验配对 Token 并拒绝任何非 `chrome-extension://` 网页 Origin（防 CSWSH）；
   - Chrome 扩展 `host_permissions` 仅声明已接入平台的必要域名，绝不申请 `<all_urls>`；Cookie、草稿、头像与私有隐私词表永不离开用户本机。
4. **开源协议与产出免责**：
   - 代码采用 **GNU GPL-3.0**（附创作者产出物不传染声明：用户通过 AgentPress 产出的文章、图片与草稿 100% 归用户本人所有，不受 GPL 传染）。

---

## 二、可扩展多平台架构（一源多端）

AgentPress 采用 **「1 份唯一源稿 → 多平台差异化适配」** 设计，当前内置 **微信公众号（`weixin`）、知乎专栏（`zhihu`）、小红书图文（`xiaohongshu`）**，并通过模块化注册层支持无缝扩展更多平台：

- **纯数据平台注册表**：[extension/core/platforms.js](extension/core/platforms.js)（定义平台元数据、草稿映射键、同步说明与提示词适配规则）
- **Service Worker 适配器注册表**：[extension/adapters/registry.js](extension/adapters/registry.js)（动态绑定各平台 `checkAuth` / `listOptions` 与仅草稿适配器）
- **通用提示词与 JSON 协议**：[prompts/multi-platform-adapt.md](prompts/multi-platform-adapt.md) 与 [extension/core/splitter.js](extension/core/splitter.js)（预留 `targetPlatforms` 数组与 `platforms` 扩展映射）
- **执行 SOP Skill 入口**：起草、适配、质检、推入 Studio 预览或调用 MCP 工具时，**必须按需加载并执行 [.agents/skills/content-publish/SKILL.md](.agents/skills/content-publish/SKILL.md)**。

---

## 三、写作风格、隐私切割与内置平台红线

- **隐私与脱敏**：严禁泄露真实姓名、雇主公司名、内网地址、本机绝对路径（如 `C:\Users\...`）与真实 API Token；Chrome 扩展与 MCP 质检的个人私有屏蔽词维护在 Studio 顶部 **「⚙️ 品牌」**（保存在 `chrome.storage.local`，不读仓库本地文件；若调用 `press_check_compliance` 也可通过 `extra_blocklist` 临时补充）。
- **事实核验与克制文风**：涉及开源项目、命令与架构时先查源码或实测核验，绝不编造基准数据；工程优先、先给结论；**禁用**「震惊」「吊打」「10倍效率」「彻底颠覆」「全网最强」等营销词；默认单篇讲透，不擅自加「下篇预告」。
- **内置平台差异化约束**：
  1. **微信公众号（`weixin`）**：建议 1500–2300 字；前 300 字直入痛点/结论/对比表；**正文严禁可点击外链**（转文末纯文本参考地址 + 引导后台回复关键词）；附 ≤54 字摘要。
  2. **知乎专栏（`zhihu`）**：保留可点击 GitHub / 文档外链，强化对比表、架构权衡与适用边界；最多绑定 **3 个**精准话题（知乎平台硬上限）；纯随笔题材可跳过知乎。
  3. **小红书图文（`xiaohongshu`）**：标题严格 **≤20 字**；正文 200–450 字 + 5–8 个精准标签；**标题、正文、标签与所有 3:4 卡片文字均严禁出现任何 URL/域名及站外导流禁词**（微信/公众号/vx/V信/加我/私信领/私信发/主页领/扫码/二维码/关注同名）；走原生多图模式（`target=image`，仅 `fill_only` 智能填表留页，滚到底部由人亲手点「暂存离开」或「发布」，绝不穿透页面封闭 Shadow DOM）。

---

## 四、开发与校验约定

- 扩展纯前端核心（`extension/core/*.js`）必须保持零外部框架依赖且可在 Node.js 24+ 直接通过 ES Module 单测。
- 本地 MCP 桥（`bridge/`）使用 Go 1.24+ 编写，可编译为跨平台单文件二进制（Windows：`dist/agentpress-bridge.exe`；macOS/Linux：`dist/agentpress-bridge`）；任何修改后须运行 `go test -v ./...` 确认安全守卫与「零 publish 工具」测试通过。
- 严禁提交 `.env`、`.privacy-blocklist.txt`、Cookie、配对 Token 或任何本地登录凭证（桥接配置持久化于 `~/.agentpress/config.json`，同样不在仓库内）。
