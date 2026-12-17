---
name: content-publish
description: >-
  End-to-end multi-platform content production and draft publishing SOP for
  MirrorPress (WeChat Official Account, Zhihu, and Xiaohongshu). Use this skill
  whenever the user asks to initialize a post, adapt one source Markdown file
  into multi-platform versions ("一鱼三吃"), render dark-cyber 3:4 cards,
  dual-ratio covers, or HTML architecture diagrams, run compliance/privacy
  checks, or sync drafts via WechatSync v2.
---

# MirrorPress 多平台内容生产与全自动推草稿 SOP (`content-publish`)

执行本流程时，默认遵守仓库根目录 [AGENTS.md](../../../AGENTS.md) 中的写作与合规红线；品牌名称、标语、头像与专栏名统一从 [templates/brand/brand.json](../../../templates/brand/brand.json) 读取。

## 一、标准 6 步执行流程

### 1. 核实事实与按题材初始化目录
```powershell
# 开源项目发布（含 wechat + zhihu + zhihu-qa + extra-channels + xhs）
uv run --python 3.11 python scripts/new_post.py YYYY-MM-<slug> "文章标题" --type opensource

# 技术实战 / 评测（含 wechat + zhihu + xhs）
uv run --python 3.11 python scripts/new_post.py YYYY-MM-<slug> "文章标题" --type tech

# 个人感想 / 随笔（跳过知乎，仅 wechat + xhs）
uv run --python 3.11 python scripts/new_post.py YYYY-MM-<slug> "文章标题" --type essay
```

### 2. 起草唯一源稿与自动架构图
- 撰写 `posts/<slug>/source.md`（先给结论与方案对比，单篇一次性讲透，不擅自加「下篇预告」）。
- 将架构图 HTML 放入 `posts/<slug>/assets/*.html`（顶部注释 `<!-- size: 1600x920 -->` 声明尺寸），渲染阶段自动输出同名 PNG。

### 3. 一鱼三吃（按题材差异化派生）
- **`wechat.md`**：1500–2300 字；前 300 字抛痛点/价值/架构图；正文零可点击外链（外链放文末纯文本 + 引导后台回复关键词）。
- **`zhihu.md`**（`tech` / `opensource` 生成）：保留可点击 GitHub 外链，强化对比表与工程权衡。
- **`xhs/copy.md`** + **`xhs/cards.json`**：零网址、零站外导流词；`xhs_title ≤ 20` 字；正文 200–450 字 + 5–8 个 `#标签`；在 `cards.json` 填写 `wechat_summary`、`wechat_collection`、`zhihu_topics`，卡片版式详见 [references/cards-schema.md](./references/cards-schema.md)。

### 4. 纯标准库无头出图与视觉验收
```powershell
uv run --python 3.11 python scripts/render_post.py posts/<slug>
```
- 自动调用本机 Chrome/Edge 生成：`assets/*.html → *.png`、`xhs/card-01..0N.png`（1080×1440）、`assets/cover-wechat.png`（1800×766）、`assets/cover-zhihu.png`（1600×900）与一站式本地验收页 `preview.html`。
- 出图后抽检渲染 PNG，确认无溢出、无截断、无单字孤行。

### 5. 强制红线与隐私质检
```powershell
uv run --python 3.11 python scripts/check_post.py posts/<slug>
```
- 必须达到 **0 项 `ERROR`** 才允许推送（拦截小红书禁词/网址、`xhs_title` 超长、公众号外链、图片断链、本机绝对路径、密钥与 `.privacy-blocklist.txt` 私有敏感词）。

### 6. 登录态体检与自动推草稿箱（只推草稿，绝不自动发布）
```powershell
# 1. 体检 Chrome 扩展与各平台登录态
uv run --python 3.11 python scripts/publish_drafts.py posts/<slug> --check-only

# 2. 演练校验
uv run --python 3.11 python scripts/publish_drafts.py posts/<slug> --dry-run

# 3. 推送草稿箱（按文件自动路由平台；有 3:4 卡片时小红书默认走原生图文 target=image 指引）
uv run --python 3.11 python scripts/publish_drafts.py posts/<slug>

# 可选：一键打开小红书图片文件夹 + 图文发布页并复制纯净正文
uv run --python 3.11 python scripts/publish_drafts.py posts/<slug> --open-xhs

# 4. 开源项目周刊自荐预览（默认安全演练，人工确认后加 --confirm 才实际提交）
uv run --python 3.11 python scripts/submit_opensource.py posts/<slug>
```

## 二、常见排查

1. **平台 Cookie 过期**：`.env` 的 `WECHATSYNC_TOKEN` 不过期，失效的是浏览器登录态（公众号约 1–3 天）。在 Chrome 重扫登录后用 `-p weixin` 单平台补推即可。
2. **知乎封面与话题**：WechatSync 知乎适配器仅同步标题/正文/正文插图；发布前按 15 秒终审清单上传 `assets/cover-zhihu.png` 并选话题。
3. **小红书图文 vs 长文**：3:4 全屏暗黑卡片优先选原生「多图图文笔记（`target=image`）」；纯文字长文才使用 `--xhs-mode article`。
