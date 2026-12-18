# Privacy Policy — AgentPress

**Effective Date:** December 18, 2026  
**Extension Name:** AgentPress — AI Multi-Platform Studio & Draft Assistant  
**Repository & Source Code (GNU GPL-3.0):** https://github.com/ericperfect/AgentPress

---

## 1. Core Commitment: Zero Data Collection, 100% Local-First

AgentPress is a **100% local-first, open-source browser extension**. We do **not** operate any backend servers, analytics services, telemetry endpoints, tracking pixels, or cloud databases.

- **No Personal Data Collection:** AgentPress does not collect, store, transmit, sell, or share any personally identifiable information (PII), browsing history, drafts, images, or authentication credentials to the developer or any third party.
- **No Remote Code Execution:** All JavaScript, CSS, Canvas 2D rendering, and Markdown formatting logic is bundled statically inside the extension package.

---

## 2. How Local Data Is Stored

All user-configured data stays strictly on your own computer inside Chrome's sandboxed `chrome.storage.local`:

- Brand settings (display name, kicker, subtitle, tagline, and optional locally uploaded avatar DataURL)
- Local private privacy blocklist keywords (used solely for pre-flight compliance screening on your device)
- Multi-platform draft inbox history and cached platform options (collections, columns, activities)
- Optional local bridge connection settings (loopback host `127.0.0.1`, port, and user-generated Bearer token)

You can clear all stored data at any time by removing the extension or clearing extension storage in Chrome.

---

## 3. Permissions & Minimum-Scope Usage

AgentPress requests only the minimum Chrome Manifest V3 permissions required for its single purpose (local multi-platform draft authoring, visual rendering, compliance checking, and draft-only form filling):

| Permission | Strictly Limited Local Purpose |
| :--- | :--- |
| `storage` / `unlimitedStorage` | Stores local drafts, brand profile, custom avatar DataURL, inline preview images, and your private compliance blocklist strictly in `chrome.storage.local`. |
| `cookies` | Read-only local login status check on supported creator domains (`mp.weixin.qq.com`, `zhihu.com`, `creator.xiaohongshu.com`) to tell you whether you are signed in. **Cookies never leave your browser.** |
| `scripting` | Executes draft-saving and option-listing scripts inside already-authenticated same-origin creator tabs **only** when explicitly initiated by the user (or the user's own local MCP client). |
| `tabs` | Opens or reuses the built-in Studio preview page (`studio.html`) and supported creator draft pages. |
| `alarms` | Keeps the MV3 Service Worker alive to maintain optional loopback WebSocket reconnection only when the user manually enables the local MCP bridge. |
| `host_permissions` (6 specific creator domains, **no `<all_urls>`**) | Limited strictly to `mp.weixin.qq.com`, `www.zhihu.com`, `zhuanlan.zhihu.com`, `api.zhihu.com`, `zhihu-pics-upload.zhimg.com`, and `creator.xiaohongshu.com` to fetch your own collections/columns/topics and save drafts/upload images directly to those platforms using your existing browser session. |

---

## 4. Optional Local MCP Bridge (`127.0.0.1`)

AgentPress works **100% standalone inside Chrome** without installing any external binary.

For advanced users who optionally choose to enable the **Local MCP Bridge** in the extension popup:
- The extension connects **exclusively to `ws://127.0.0.1:<port>/ws`** (local loopback only) authenticated with a user-controlled Bearer token.
- No traffic is ever routed through external servers.

---

## 5. Draft-Only Safety Boundary

AgentPress physically omits public publishing APIs and buttons. All platform adapters stop at saving drafts or pre-filling the official editor so the creator always performs the final human review and manual publish action.

---

## 6. Contact & Open-Source Verification

Because AgentPress is open source under GNU GPL-3.0, anyone can audit every line of source code at https://github.com/ericperfect/AgentPress.  
For privacy questions or security reports, please open an issue at https://github.com/ericperfect/AgentPress/issues.

---

# 隐私政策（中文版）— AgentPress

**生效日期：** 2026 年 12 月 18 日

1. **零数据收集与 100% 本地运行**：AgentPress 不搭建任何远端服务器，不收集、不上传、不出售用户的任何账号凭证、Cookie、草稿正文、图片、隐私屏蔽词或浏览历史，也不包含任何远程加载执行代码与统计埋点。
2. **数据存储位置**：品牌配置、本地头像、私有隐私词表与草稿箱仅保存在用户本机浏览器的 `chrome.storage.local` 中，卸载扩展即可完全清除。
3. **权限最小化**：扩展不申请 `<all_urls>`，仅声明公众号、知乎与小红书 6 个创作者后台域名；`cookies` 仅用于本地只读探测登录态，永不离开浏览器；所有草稿保存请求仅在用户（或用户本机回环 `127.0.0.1` 的自托管 MCP 客户端）明确触发时直接发往对应官方平台。
4. **物理仅存草稿**：扩展不包含任何自动公开发布能力，最终公开发布始终由创作者本人手动确认。
5. **联系方式**：源码公开于 https://github.com/ericperfect/AgentPress，如有隐私或安全问题请通过 GitHub Issues 联系。
