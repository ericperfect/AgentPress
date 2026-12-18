# AgentPress — Chrome Web Store 上架填报清单（可直接复制粘贴）

> 发布包路径：`D:\eric\Code\idea\AgentPress\dist\agentpress-extension-v0.2.2.zip`  
> 隐私政策公开链接：`https://github.com/ericperfect/AgentPress/blob/main/PRIVACY.md`  
> 商店视觉素材目录：`D:\eric\Code\idea\AgentPress\docs\cws\`

---

## 1. Store Listing（商店商品详情）

- **Language（主要语言）**：Chinese (Simplified) — 可同时在英文版加一段英文简介方便海外审核员阅读
- **Extension Name（名称，≤75 字符，同步自 manifest.json）**：
  `AgentPress — AI 多平台创作与 1:1 终审台`
- **Summary（简短摘要，≤132 字符，同步自 manifest.json）**：
  `本地多平台 1:1 创作终审台与草稿助手：多风格出图、红线质检，仅存草稿且 Cookie 不出本机。`
- **Category（分类）**：`Workflow & Planning`（工作流与规划 / Productivity）
- **Official URL / Homepage**：`https://github.com/ericperfect/AgentPress`
- **Support URL**：`https://github.com/ericperfect/AgentPress/issues`

### Detailed Description（详细说明 — 中英双语，方便中文用户和英文审核员秒懂）

```text
AgentPress is a 100% local-first, open-source (GNU GPL-3.0) multi-platform draft authoring studio and draft-only publishing assistant for technical creators.

【100% Standalone in Chrome — Zero External Setup Required】
Open the built-in AgentPress Studio directly from the toolbar icon to:
1. One-Source Multi-Platform Adaptation: Paste a single Markdown article and split it locally by rules (or import structured JSON from any web LLM) for WeChat Official Account, Zhihu Column, and Xiaohongshu image notes.
2. Side-by-Side 3-Theme Canvas 2D Rendering: Instantly generate 2.35:1 covers (1800×766), 16:9 covers (1600×900), and 3:4 high-DPI cards (1080×1440, including product screenshot showcase cards) in Cyber Dark, Apple Light, and Warm Editorial themes — 100% inside browser Canvas 2D with zero Python/Node dependencies.
3. 1:1 WYSIWYG Pre-Flight Review: Live-edit with real-time 390px WeChat mobile preview (with adaptive zoom & dark-mode simulation), 690px Zhihu desktop preview, and Xiaohongshu 3:4 card carousel preview.
4. Local Compliance & Privacy Gate: Catch banned keywords, external links in WeChat body, >20-char titles, local file paths, leaked API tokens, and your own private blocklist (stored strictly in chrome.storage.local) before saving any draft.
5. Draft-Only One-Click Sync: Safely save formatted drafts (with inline images, covers, collections, columns, topics, and tags) to your logged-in creator dashboards. Physically draft-only — never triggers public publishing.

【Optional Advanced Feature: Local AI Agent / MCP Bridge】
Developers using Codex, Cursor, Claude Code, Antigravity, or Gemini CLI can optionally run the open-source single-file local bridge on 127.0.0.1 (Bearer token authenticated) so their local AI Agent can automate multi-platform adaptation, compliance checks, and Studio previewing while keeping all cookies and drafts strictly on their own computer.

---

AgentPress 是一款 100% 本地优先、开源（GNU GPL-3.0）的多平台技术创作 1:1 终审台与仅草稿同步助手，专为个人创作者与 AI Agent 工作流打造：

- 纯扩展零环境独立可用：无需安装任何命令行工具，点开插件进入内置 Studio 即可贴入 1 份 Markdown 源稿，按本地规则拆分或粘贴任意网页大模型生成的 JSON；
- 浏览器原生 Canvas 2D 三风格出图：内置「赛博暗黑」「极简苹果白」「暖调杂志风」（亦支持自定义配色与实拍图透传），实时生成 2.35:1 / 16:9 封面与 3:4 高清多图卡片（含产品实拍展示卡）；
- 1:1 实时终审与红线隐私拦截：支持公众号 390px 自适应真机预览、知乎 690px 版心预览与小红书多图轮播，发前自动拦截限流禁词、本机绝对路径、密钥与仅存本机的私有隐私词表；
- 物理仅存草稿，Cookie 永不出本机：零远端服务器，一键把封面、正文插图、合集、专栏、话题安全填入官方草稿箱，绝不自动公开发布；
- 可选本地 AI Agent / MCP 桥接：开发者可按需运行开源本地回环桥（127.0.0.1），让 Cursor / Codex / Claude Code 等本地 Agent 通过标准 MCP 全自动驱动改写、出图与填草稿。

开源仓库与完整文档：https://github.com/ericperfect/AgentPress
```

---

## 2. Privacy Practices（隐私实践与权限理由 — 审核核心，逐项复制）

### Single Purpose Description（单一用途说明）
```text
AgentPress provides a local-first multi-platform content drafting studio (Markdown adaptation, browser Canvas 2D cover/card generation, local compliance checking) and draft-only saving to supported creator platforms (WeChat Official Account, Zhihu, and Xiaohongshu) without ever triggering automatic public publishing.
```

### Permission Justifications（权限逐项说明）

- **`storage` / `unlimitedStorage`**
  ```text
  Stores the user's local draft inbox, brand profile (including optional locally uploaded avatar DataURL), inline article preview images, cached platform options, and private compliance blocklist strictly in chrome.storage.local on the user's device. unlimitedStorage prevents quota errors when storing multiple illustrated drafts with high-resolution PNG previews locally.
  ```

- **`cookies`**
  ```text
  Used strictly for local, read-only authentication status checks on the three supported creator domains (mp.weixin.qq.com, zhihu.com, creator.xiaohongshu.com) so the extension popup and Studio can display whether the user is currently logged in before attempting a draft save. Cookies are never transmitted to any third-party server or external host.
  ```

- **`scripting`**
  ```text
  Executes same-origin helper functions in the user's already-logged-in WeChat Official Account and Zhihu creator tabs only when the user explicitly clicks "Sync Options" or "Save Draft" (or triggers a draft-only RPC from their own authenticated local loopback MCP client). Used strictly to read the user's own collections/columns and save formatted drafts with images—never to publish publicly.
  ```

- **`tabs`**
  ```text
  Opens or focuses the extension's own Studio review page (studio.html) and locates/opens supported creator draft tabs (WeChat MP, Zhihu Zhuanlan, Xiaohongshu Creator) when syncing drafts or fetching creator options.
  ```

- **`alarms`**
  ```text
  Used solely to periodically wake the MV3 Service Worker to maintain the optional user-enabled WebSocket connection to the user's own local loopback bridge (ws://127.0.0.1:<port>/ws). Inactive unless the user manually enables Local MCP Bridge in the popup.
  ```

- **`host_permissions` (`mp.weixin.qq.com`, `www.zhihu.com`, `zhuanlan.zhihu.com`, `api.zhihu.com`, `zhihu-pics-upload.zhimg.com`, `creator.xiaohongshu.com`)**
  ```text
  Strictly scoped to the 3 supported Chinese creator platforms (no <all_urls>). Required to check login state, list the user's real collections/columns/topics, upload article covers and inline images directly to the platform's official image CDN/OSS endpoints, and save drafts using the user's own browser session.
  ```

- **Are you using remote code?（是否使用远程代码）**：
  - 选择 **`No, I am not using remote code`**

- **Data Usage（数据收集声明）**：
  - 所有数据类型均 **不勾选**（零数据收集）
  - 底部 3 个合规承诺复选框 **全部勾选**（不出售数据、不用于核心功能之外目的、不用于信用评估）

- **Privacy Policy URL**：
  `https://github.com/ericperfect/AgentPress/blob/main/PRIVACY.md`

---

## 3. Test Instructions for Reviewer（给海外审核员的免登录测试说明 — 极大提升一次过审率！）

> 粘贴到 CWS 后台 **Test Instructions / Notes for Reviewer** 栏：

```text
AgentPress is 100% functional standalone without logging into any third-party platform and without installing the optional local MCP bridge:

1. Click the AgentPress toolbar icon -> click "打开 1:1 创作工作台" (Open 1:1 Studio) to open studio.html.
2. In Tab 1 ("源稿与导入" / Source & Import), click "加载示例源稿" (Load Demo Source) and then click "按规则生成多端草稿" (Split by Rules) to generate adapted drafts for all 3 platforms locally in ~0.1s.
3. In Tab 2 ("三风格对比" / 3-Style Compare), inspect the browser-native Canvas 2D rendering across Cyber Dark, Apple Light, and Warm Editorial themes, edit cover titles, and switch themes.
4. Inspect Tab 3 (WeChat 390px mobile preview with adaptive zoom & dark-mode simulation), Tab 4 (Zhihu 690px desktop preview), and Tab 5 (Xiaohongshu 3:4 card carousel preview).
5. Click the green/amber compliance badge ("质检通过") in the top bar or open "品牌" (Brand & Local Privacy Blocklist) to test local privacy keyword blocking and PNG export downloads.

Note on third-party creator domains (WeChat Official Account, Zhihu, Xiaohongshu):
These Chinese creator platforms require regional phone/QR login for actual draft-saving calls. All draft-sync actions strictly stop at saving drafts or pre-filling the editor (never auto-publishing). The optional Local MCP Bridge toggle in the popup is OFF by default and connects exclusively to 127.0.0.1 when manually enabled by developers.

Full auditable open-source code (GNU GPL-3.0): https://github.com/ericperfect/AgentPress
```

---

## 4. Visual Assets Checklist（全部已生成并校验 24-bit 无透明 PNG）

| 商店位 | 要求分辨率 | 文件路径 |
| :--- | :--- | :--- |
| 扩展图标 | `128×128` | `extension/icons/icon-128.png` |
| 截图 1（三风格同屏对比） | `1280×800` | `docs/cws/screenshot-01-themes-1280x800.png` |
| 截图 2（公众号 1:1 预览与缩放） | `1280×800` | `docs/cws/screenshot-02-wechat-1280x800.png` |
| 截图 3（知乎 690px 预览与插图） | `1280×800` | `docs/cws/screenshot-03-zhihu-1280x800.png` |
| 截图 4（小红书 3:4 实拍卡片轮播） | `1280×800` | `docs/cws/screenshot-04-xhs-1280x800.png` |
| 截图 5（架构与本地安全边界） | `1280×800` | `docs/cws/screenshot-05-architecture-1280x800.png` |
| 小宣传图 (Small Promo Tile) | `440×280` | `docs/cws/promo-small-440x280.png` |
| 顶部大图 (Marquee Promo Tile) | `1400×560` | `docs/cws/promo-marquee-1400x560.png` |
