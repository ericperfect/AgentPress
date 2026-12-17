<div align="center">

# MirrorPress

**AI 驱动、纯本地零依赖的多平台技术内容创作与草稿分发工作台**

*一份 `source.md` 源稿 → AI 一鱼三吃 → 10 秒无头渲染暗黑卡片/双比例封面/架构图 → 红线与隐私质检 → 半自动安全推送三端草稿箱*

[![License: MIT](https://img.shields.io/badge/License-MIT-22d3ee.svg)](LICENSE)
[![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-00f0b5.svg)](#快速开始)
[![Zero Python Deps](https://img.shields.io/badge/Python_Deps-0_External-0ea5e9.svg)](#设计取舍)
[![Platforms](https://img.shields.io/badge/Platforms-WeChat_%7C_Zhihu_%7C_Xiaohongshu-6366f1.svg)](#核心特性)

[简体中文](README.zh-CN.md) · [English](README.md)

</div>

---

![MirrorPress Workflow Architecture](docs/workflow-architecture.png)

## 为什么做 MirrorPress？

对兼职写技术内容的开发者和独立创作者来说，**最消耗心力的往往不是写文章，而是写完之后长达 1 小时的机械劳动**：

- **微信公众号（个人未认证订阅号）**：没有官方发稿 API、正文不能点击外链、暗黑表头容易在客户端隐身、还要配 2.35:1 封面与合集摘要；
- **知乎专栏**：读者偏好理性深度对比和可点击的 GitHub 外链，但同步工具通常不传 16:9 封面和话题标签；
- **小红书**：标题硬上限 20 字、出现任意网址或「微信/公众号/私信领/扫码」即触发限流，还要制作统一的 3:4 竖版信息卡片；
- **跨平台隐私边界**：写技术复盘时一不小心就可能漏出本机路径、公司名、内网地址或测试 Token。

**MirrorPress** 把这套「从写作到推草稿箱」的完整工程流水线沉淀成 **「`AGENTS.md` 常驻规则 + `.agents/skills` 按需技能 + 纯 Python 标准库脚本 + WechatSync v2 本地桥接」**，在 **零 Python 第三方依赖、零 Playwright 内核下载、零账号密码上云** 的前提下，把重复操作压缩到最后 15 秒人工终审。

---

## 核心特性

- **配置驱动，30 秒换品牌**：只需修改 [templates/brand/brand.json](templates/brand/brand.json)（品牌名、标语、头像、GitHub 主页、默认回复关键词、知乎专栏），所有封面、卡片、脚手架与验收台自动生效。
- **按题材智能路由（`--type`）**：
  - `opensource`：自动生成 `wechat.md` + `zhihu.md` + `zhihu-qa.md`（知乎高意图问答）+ `xhs/` + `extra-channels.md`（阮一峰《科技爱好者周刊》/ HelloGitHub 自荐稿）；
  - `tech`：自动生成公众号 + 知乎 + 小红书三端骨架；
  - `essay`：个人随笔自动跳过知乎，仅保留公众号 + 小红书。
- **零外部 Python 依赖的无头视觉引擎**：
  - 直接调用本机已安装的 Chrome / Edge 无头模式（隔离临时 `--user-data-dir`，不干扰日常浏览器），无需安装 Playwright 或下载数百 MB 浏览器内核；
  - 一条命令同时输出：**`assets/*.html → *.png` 自动架构图** + **微信公众号 2.35:1 封面（`1800×766`）** + **知乎 16:9 封面（`1600×900`）** + **5 种版式小红书 3:4 暗黑赛博卡片（`1080×1440`）** + **一站式本地验收台 `preview.html`**。
- **发布前硬拦截质检（`check_post.py`）**：
  - 自动拦截小红书网址/域名与站外导流禁词、`xhs_title > 20` 字、公众号正文不可点击外链、图片断链、本机绝对路径与密钥特征、自定义私有隐私词表（`.privacy-blocklist.txt`，永不入 Git），并对油腻营销词发出软提醒。
- **安全推草稿箱 + 15 秒人工终审清单（`publish_drafts.py`）**：
  - 基于开源浏览器扩展 **WechatSync v2**（文章同步助手）本地 WebSocket 桥接复用登录态，Cookie 永不离开本机；
  - 推送前自动执行 `wechatsync doctor --json` 体检登录态，单平台 Cookie 过期时给出直达登录链接而不阻塞其他平台；
  - 公众号自动编译内联品牌 CSS（修复暗黑表头反色与英文单词断行）并上传封面与正文插图；
  - 小红书检测到 3:4 卡片时**默认走原生多图图文模式（`target=image`）**，避开长文笔记白框裁切，支持 `--open-xhs` 一键打开图片文件夹 + 发布页并复制去重复标题后的纯净正文；
  - **人工终审铁律**：所有平台仅推草稿箱，`submit_opensource.py` 默认安全演练，绝不自动点击公开发布或自动提交第三方公开 Issue。

---

## 渲染效果预览

以下全部由内置示例目录 [posts/2026-01-hello-mirrorpress/](posts/2026-01-hello-mirrorpress/) 运行 `scripts/render_post.py` 10 秒零依赖生成：

<table>
  <tr>
    <td align="center" width="50%">
      <img src="posts/2026-01-hello-mirrorpress/assets/cover-wechat.png" alt="WeChat Cover 2.35:1" />
      <br /><sub>微信公众号 2.35:1 封面（1800×766）</sub>
    </td>
    <td align="center" width="50%">
      <img src="posts/2026-01-hello-mirrorpress/assets/cover-zhihu.png" alt="Zhihu Cover 16:9" />
      <br /><sub>知乎专栏 16:9 封面（1600×900）</sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td align="center" width="33%">
      <img src="posts/2026-01-hello-mirrorpress/xhs/card-01.png" alt="XHS Card 01" />
      <br /><sub>封面卡（cover · 1080×1440）</sub>
    </td>
    <td align="center" width="33%">
      <img src="posts/2026-01-hello-mirrorpress/xhs/card-02.png" alt="XHS Card 02" />
      <br /><sub>要点卡（bullets · 1080×1440）</sub>
    </td>
    <td align="center" width="33%">
      <img src="posts/2026-01-hello-mirrorpress/xhs/card-03.png" alt="XHS Card 03" />
      <br /><sub>品牌收尾卡（ending · 1080×1440）</sub>
    </td>
  </tr>
</table>

---

## 快速开始

### 前置条件
- **Python 3.11+**（推荐配合 `uv`，脚本仅使用标准库，**无需 `pip install` 任何依赖**）
- 本机已安装 **Chrome** 或 **Edge**（用于无头截图渲染）
- 如需自动推送草稿箱：安装 Node.js 20+、`npm install -g @wechatsync/cli` 与 Chrome 扩展「文章同步助手（WechatSync v2）」

### 1. 克隆并配置你的品牌与隐私词表

```bash
git clone https://github.com/ericperfect/MirrorPress.git
cd MirrorPress

# 1. 修改品牌信息（名称、标语、头像路径、专栏名、默认关键词）
# 编辑 templates/brand/brand.json

# 2. （可选）配置本地私有隐私词表（绝不入 Git）
cp .privacy-blocklist.example.txt .privacy-blocklist.txt

# 3. （如需自动推草稿箱）配置 WechatSync 扩展 Token（绝不入 Git）
cp .env.example .env
```

### 2. 体验内置示例：10 秒出图 + 质检 + 验收台

```bash
# 一键渲染封面、架构图、小红书 3:4 卡片与本地 preview.html 验收页
python scripts/render_post.py posts/2026-01-hello-mirrorpress

# 单独运行红线与隐私质检
python scripts/check_post.py posts/2026-01-hello-mirrorpress
```

### 3. 创建你的第一篇文章并推送草稿箱

```bash
# 按题材初始化（--type 支持 tech | opensource | essay）
python scripts/new_post.py 2026-02-my-first-post "文章标题" --type tech

# 让你的 AI 编程助手（Cursor / Antigravity / Claude Code / Codex）读取
# AGENTS.md 与 .agents/skills/content-publish/SKILL.md，基于 source.md 派生各端稿件

# 渲染视觉资产 & 质检
python scripts/render_post.py posts/2026-02-my-first-post

# 推送前体检浏览器扩展与登录态
python scripts/publish_drafts.py posts/2026-02-my-first-post --check-only

# 推送到多平台草稿箱（只存草稿，绝不自动点发；加 --open-xhs 可一键打开小红书图文发布页）
python scripts/publish_drafts.py posts/2026-02-my-first-post
```

### 4. 开源项目顺手分发（仅 `opensource` 题材）

```bash
# 默认安全演练模式：预览阮一峰《科技爱好者周刊》Issue 标题正文与 HelloGitHub 指引
python scripts/submit_opensource.py posts/2026-02-my-open-source

# 人工确认无误后，追加 --confirm 才调用 gh issue create 实际提交
python scripts/submit_opensource.py posts/2026-02-my-open-source --confirm
```

---

## 设计取舍

| 维度 | 传统手工 / 收费排版工具 | Playwright 网页爬虫流 | MirrorPress |
| :--- | :--- | :--- | :--- |
| **Python 依赖** | 无 | Playwright + 浏览器内核（数百 MB） | **0 外部依赖**（纯标准库 + 本机 Chrome） |
| **出图效率** | 手动切图做封面（30–60 分钟） | 可自动化，但模板维护分散 | **10 秒**统一渲染架构图 + 双封面 + 3:4 卡片 |
| **防封号安全** | 安全但极耗时间 | 模拟登录/点击易触发滑块风控 | **本地扩展复用 Cookie + 只推草稿箱** |
| **AI 协同方式** | 每次重新粘贴长 Prompt | 硬编码在脚本里难复用 | **`AGENTS.md` + 按需 `SKILL.md` 渐进披露** |
| **合规与隐私** | 靠肉眼检查，易漏删公司词/禁词 | 通常无内容合规拦截 | **发布前强制拦截红线词与 `.privacy-blocklist`** |

---

## 目录结构

```text
MirrorPress/
├── AGENTS.md                        # 常驻规则：品牌定位、隐私切割与三平台红线
├── .agents/skills/content-publish/  # 按需加载的 AI Skill（Cursor/Claude/Antigravity 通用）
│   ├── SKILL.md
│   └── references/cards-schema.md   # 5 种 3:4 卡片版式字段说明
├── templates/
│   ├── brand/brand.json             # 单文件品牌配置（名称/标语/头像/专栏）
│   ├── brand/avatar.svg             # 默认几何暗黑徽标（替换为你的头像即可）
│   ├── xhs-card.html                # 小红书 3:4 卡片暗黑赛博引擎（1080×1440）
│   ├── cover.html                   # 公众号 2.35:1 + 知乎 16:9 双比例封面引擎
│   └── wechat-theme.css             # 兼容 md.doocs.org 的备用微信主题 CSS
├── scripts/
│   ├── brand_config.py              # 品牌配置与头像编码加载器
│   ├── new_post.py                  # 按题材自动路由的文章初始化脚本
│   ├── render_post.py               # 纯标准库无头出图 + preview.html 验收台
│   ├── check_post.py                # 红线合规、营销词与私有隐私词表质检
│   ├── publish_drafts.py            # 登录态体检 + 自动路由推草稿箱 + 15 秒终审清单
│   └── submit_opensource.py         # 阮一峰周刊 / HelloGitHub 安全自荐助手
├── docs/workflow-architecture.html  # 架构图 HTML 源码与 PNG
└── posts/2026-01-hello-mirrorpress/ # 可直接运行的完整示例文章
```

---

## 致谢与关联项目

- 浏览器本地草稿桥接基于开源项目 [WechatSync](https://github.com/wechatsync/Wechatsync)（`@wechatsync/cli`）。
- 配套个人本地 AI 记忆底座：[MirrorBrain](https://github.com/ericperfect/MirrorBrain)（基于 Obsidian + MCP 的个人 AI 镜像大脑）。

---

## 作者与交流

如果 MirrorPress 帮你在内容创作上省下了重复排版与切图的时间，欢迎点一个 Star ⭐ 或提 Issue / PR 一起完善更多卡片版式与平台适配。

- 更多 AI 技术实战、独立造物（如 [MirrorBrain](https://github.com/ericperfect/MirrorBrain) / MirrorPress）与工程师视角的清醒思考，可关注我的个人自媒体（公众号 / 知乎 / 小红书同名）：**「硅基镜像埃里克」**。
- 开源协议：[MIT License](LICENSE)
