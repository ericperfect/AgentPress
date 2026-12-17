<div align="center">

# MirrorPress

**AI-Driven, Zero-Dependency Multi-Platform Tech Publishing Workbench**

*One `source.md` → AI Multi-Platform Adaptation → 10s Headless Dark-Cyber Cards, Covers & Diagrams → Privacy & Compliance Gate → Safe Draft-Only Sync*

[![License: MIT](https://img.shields.io/badge/License-MIT-22d3ee.svg)](LICENSE)
[![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-00f0b5.svg)](#quick-start)
[![Zero Python Deps](https://img.shields.io/badge/Python_Deps-0_External-0ea5e9.svg)](#why-mirrorpress)

[简体中文](README.zh-CN.md) · [English](README.md)

</div>

---

![MirrorPress Workflow Architecture](docs/workflow-architecture.png)

## Why MirrorPress?

Writing a technical post is only half the battle. Publishing across **WeChat Official Account**, **Zhihu**, and **Xiaohongshu (RED)** usually burns another hour on repetitive formatting, resizing covers, cutting 3:4 cards, scrubbing forbidden words, and fighting platform quirks.

**MirrorPress** turns that entire workflow into a lightweight, local-first engineering pipeline built on **zero external Python dependencies**:

1. **Single-file Brand Config (`templates/brand/brand.json`)**: Change brand name, tagline, avatar, column, and keyword in one JSON file — every cover, 3:4 card, scaffold, and preview page updates automatically.
2. **Topic-Routed Scaffolding (`scripts/new_post.py --type`)**:
   - `opensource`: WeChat + Zhihu + Zhihu Q&A (`zhihu-qa.md`) + Xiaohongshu + Weekly/HelloGitHub drafts (`extra-channels.md`).
   - `tech`: WeChat + Zhihu + Xiaohongshu.
   - `essay`: WeChat + Xiaohongshu only (automatically skips Zhihu).
3. **Zero-Dependency Headless Visual Renderer (`scripts/render_post.py`)**:
   - Invokes your locally installed Chrome/Edge with an isolated temporary `--user-data-dir` (no Playwright or 300 MB browser download).
   - Auto-renders `posts/<slug>/assets/*.html` architecture diagrams, WeChat 2.35:1 covers (`1800×766`), Zhihu 16:9 covers (`1600×900`), 5 dark-cyber Xiaohongshu 3:4 card layouts (`1080×1440`), and an all-in-one local review page (`preview.html`).
4. **Hard Compliance & Privacy Gate (`scripts/check_post.py`)**:
   - Blocks Xiaohongshu URLs/forbidden off-platform terms, `>20`-char titles, clickable external links in WeChat bodies, broken image links, local filesystem paths, secret tokens, and your gitignored `.privacy-blocklist.txt`.
5. **Safe Draft-Only Sync (`scripts/publish_drafts.py`)**:
   - Uses [WechatSync v2](https://github.com/wechatsync/Wechatsync) local WebSocket bridge so your browser cookies never leave your machine.
   - Runs pre-flight auth diagnostics (`wechatsync doctor --json`), compiles inline-safe WeChat HTML, routes Xiaohongshu 3:4 cards to native `target=image` mode (`--open-xhs` helper), and **never auto-publishes** — always leaving final review to a human.
6. **Agent-Ready (`AGENTS.md` + `.agents/skills/content-publish/`)**:
   - Works out of the box with Cursor, Antigravity, Claude Code, and Codex via progressive-disclosure Agent Skills.

---

## Quick Start

```bash
git clone https://github.com/ericperfect/MirrorPress.git
cd MirrorPress

# 1. Render the built-in demo post (covers + 3:4 cards + local preview.html)
python scripts/render_post.py posts/2026-01-hello-mirrorpress

# 2. Run privacy & platform compliance checks
python scripts/check_post.py posts/2026-01-hello-mirrorpress

# 3. Scaffold your own post
python scripts/new_post.py 2026-02-my-post "Post Title" --type tech

# 4. (Optional) Configure .env with your WechatSync token, then check auth & push drafts
cp .env.example .env
python scripts/publish_drafts.py posts/2026-02-my-post --check-only
python scripts/publish_drafts.py posts/2026-02-my-post
```

For full Chinese documentation, platform rules, and setup notes, see [README.zh-CN.md](README.zh-CN.md).

## License

[MIT](LICENSE) — Built by [Eric](https://github.com/ericperfect) (companion project to [MirrorBrain](https://github.com/ericperfect/MirrorBrain)).
