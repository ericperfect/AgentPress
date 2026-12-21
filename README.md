<div align="center">

# AgentPress

**Agent-Driven Multi-Platform Publishing Engine (MCP + Agent Skill + Chrome Extension)**

<p>Connect Codex, Cursor, Claude Code, Antigravity, Gemini CLI, WorkBuddy, or any local AI Agent / Harness to automate multi-platform rewriting, cover &amp; 3:4 card generation, compliance gating, and one-click sync of covers, topics, and collections to WeChat, Zhihu, Xiaohongshu, and more — ready for final publish (100% local, no cloud cookies, physically draft-only; also works standalone in Chrome with zero CLI).</p>

[![Chrome Web Store](https://img.shields.io/badge/Chrome_Web_Store-Install_Extension-4285F4?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/jbmdbnlhddkagfbdmjkdeldhphppgmdj)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-22d3ee.svg)](LICENSE)
[![Agent & MCP Ready](https://img.shields.io/badge/Agent%20%2F%20MCP-Streamable_HTTP_7MB_Go-0ea5e9.svg)](#mode-1-local-ai-agent--harness-mcp--skill-recommended)
[![Zero Python/Node](https://img.shields.io/badge/Runtime-0_Python_%7C_0_Node-00f0b5.svg)](#quick-start)
[![Extensible Platforms](https://img.shields.io/badge/Platforms-WeChat_%7C_Zhihu_%7C_XHS_%2B_Extensible-6366f1.svg)](#extensible-multi-platform-architecture)

[Chrome Web Store](https://chromewebstore.google.com/detail/jbmdbnlhddkagfbdmjkdeldhphppgmdj) · [简体中文](README.zh-CN.md) · [English](README.md) · [Privacy Policy](PRIVACY.md)

<br/>

![AgentPress v0.2 Architecture](docs/workflow-architecture.png)

</div>

---

## Why AgentPress?

Publishing technical content across multiple creator platforms usually wastes an hour on repetitive formatting, resizing covers, rendering 3:4 cards, scrubbing forbidden words, and bouncing between backend tabs after discovering a tiny typo in a pushed draft.

**AgentPress** turns multi-platform content production into an **Agent-native local pipeline** (Chrome MV3 Extension + optional ~7MB standalone Go Streamable HTTP MCP bridge, zero Python / zero Node):

1. **Agent & Harness Native (Built-in MCP Skills + Optional Client Skill)**: The ~7MB Go MCP bridge embeds the full 5-step workflow, platform red lines, and 6-layout card schema directly inside `initialize.instructions` and the local `press_read_skill` tool — so **Codex, Cursor, Claude Code, Antigravity, Gemini CLI, and WorkBuddy** work out of the box in *any* folder with zero extra skill install (**12 strictly draft-only MCP tools**). An optional thin client trigger skill ([`.agents/skills/agentpress/SKILL.md`](.agents/skills/agentpress/SKILL.md)) is also included for stricter client-side routing.
2. **Automated Visual Assets & Full Platform Options**: Browser-native Canvas 2D renders 3 curated themes (**Cyber Dark**, **Apple Light**, **Warm Editorial**) into 2.35:1 WeChat covers (`1800×766`), 16:9 Zhihu covers (`1600×900`), and 6 structured 3:4 card layouts (`1080×1440`, including `showcase` product screenshot cards) — plus live 1:1 previews (with inline body image passthrough & adaptive zoom) before syncing so you never bounce between backend tabs to fix typos.
3. **Real-Time Compliance & Local Privacy Gate**: Scans covers, bodies, custom HTML, tags, and all cards to block forbidden words, URLs in Xiaohongshu, `>20`-char titles, clickable WeChat links, local paths, secret tokens, and your private local blocklist.
4. **Physically Draft-Only / Fill-Only & 100% Local**: Zero automated live publishing anywhere in the codebase. Cookies, drafts, avatars, and privacy lists never leave your machine; final publishing is always clicked by the human creator.
5. **Standalone Zero-CLI Mode Included**: Don't run a local agent? Use the Chrome extension standalone with built-in rule splitting or copy the self-contained AI prompt (`prompts/multi-platform-adapt.md`) for any web LLM.

---

## Quick Start

### Mode 1: Local AI Agent / Harness (MCP + Skill, Recommended)

1. Install the Chrome extension:
   - **Recommended (1-Click Install & Auto-Updates)**: Install directly from the **[Chrome Web Store](https://chromewebstore.google.com/detail/jbmdbnlhddkagfbdmjkdeldhphppgmdj)**;
   - **Offline / Manual Sideload**: Download `agentpress-extension-v0.2.2.zip` from [GitHub Releases](https://github.com/ericperfect/AgentPress/releases) and unzip it anywhere (or clone this repo and use `extension/`), then open `chrome://extensions/` → enable **Developer Mode** → **Load unpacked**.
2. Run the ~7MB standalone Go MCP bridge (zero Python/Node; binds `127.0.0.1:9533` only; config auto-saved to `~/.agentpress/config.json`; supports user-level background autostart via `install` / `uninstall` with **zero admin/UAC required**):
   - **Option A (Recommended — Prebuilt Single Binary, place in ANY permanent folder)**: Download from [GitHub Releases](https://github.com/ericperfect/AgentPress/releases):
     - **Windows**: `agentpress-bridge-windows-amd64.exe` — double-click to run once, or run `.\agentpress-bridge-windows-amd64.exe install` for silent windowless login autostart (`uninstall` to remove)
     - **macOS**: `agentpress-bridge-darwin-arm64` (Apple Silicon) or `amd64` — `chmod +x ./agentpress-bridge-darwin-arm64 && ./agentpress-bridge-darwin-arm64 install` (LaunchAgent; or `serve` for foreground)
     - **Linux**: `agentpress-bridge-linux-amd64` — `chmod +x ./agentpress-bridge-linux-amd64 && ./agentpress-bridge-linux-amd64 install` (`systemd --user`; or `serve` for foreground)
   - **Option B (Build from Source, Go 1.24+)**:
     ```bash
     # Build from source (Windows: -o ../dist/agentpress-bridge.exe)
     cd bridge && go build -ldflags="-s -w" -o ../dist/agentpress-bridge . && cd ..
     ./dist/agentpress-bridge install   # or `serve` for foreground
     ```
3. Enable **Local MCP Bridge** in the Chrome extension popup, paste the pairing token (or start with `--port` / `--token`), and click **Copy MCP JSON Config**.
4. Paste into your MCP client (`http://127.0.0.1:9533/mcp` with `Authorization: Bearer <token>` — snippets for Antigravity, Cursor, WorkBuddy, Codex CLI, Claude Code, and Gemini CLI in [docs/EXTENSION_SETUP.md](docs/EXTENSION_SETUP.md)).
5. Your agent now automates the full 5-step workflow out of the box via **12 draft-only MCP tools** (`press_read_skill`, `press_status`, `press_list_options`, `press_check_compliance`, `press_open_studio`, `press_get_studio_draft`, `press_sync_studio_draft`, `wechat_save_draft`, `wechat_set_keyword_reply`, `wechat_open_editor`, `zhihu_save_draft`, `xhs_fill_note`) — full platform rules & card schemas are embedded directly in the MCP server (`initialize.instructions` + `press_read_skill`).

### Mode 2: Standalone Chrome Extension (Zero CLI / Web LLMs)

1. Install the Chrome extension from the **[Chrome Web Store](https://chromewebstore.google.com/detail/jbmdbnlhddkagfbdmjkdeldhphppgmdj)** (or load the unpacked release zip above) and click the **AgentPress** toolbar icon → **Open Multi-Platform Studio**.
2. Paste 1 source Markdown in **Source & Import**, run the local rule splitter (or copy the AI adaptation prompt for any web LLM and paste back the JSON), confirm your visual theme & previews, and click **Fill Selected Draft Boxes**.

---

## Extensible Multi-Platform Architecture

AgentPress currently ships with built-in adapters for **WeChat Official Account (`weixin`)**, **Zhihu (`zhihu`)**, and **Xiaohongshu (`xiaohongshu`)**, backed by a modular platform registry:
- Register platform metadata & adaptation rules in [`extension/core/platforms.js`](extension/core/platforms.js);
- Add a draft-only adapter under `extension/adapters/<id>.js` and bind it in [`extension/adapters/registry.js`](extension/adapters/registry.js);
- Wire the platform's draft-sync branch in [`extension/studio/studio.js`](extension/studio/studio.js) (`executeDraftSyncForPlatforms`);
- Declare minimal `host_permissions` in [`extension/manifest.json`](extension/manifest.json) and expose its draft tool in [`bridge/tools.go`](bridge/tools.go).

See [README.zh-CN.md](README.zh-CN.md) and [docs/EXTENSION_SETUP.md](docs/EXTENSION_SETUP.md) for detailed Chinese documentation.

---

## License

**[GNU GPL-3.0](LICENSE)** with explicit **Creator Content Non-Contagion Exemption**: all articles, images, cards, and drafts you create with AgentPress belong 100% to you and are never subject to GPL copyleft.

Built by [Eric](https://github.com/ericperfect) (companion project to [MirrorBrain](https://github.com/ericperfect/MirrorBrain)).
