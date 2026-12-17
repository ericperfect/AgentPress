<!-- 公众号发布提醒：
1. 封面图：assets/cover-wechat.png（2.35:1）
2. 建议合集：AI 实战
3. 正文勿放可点击外链；外链放文末纯文本 + 引导后台回复关键词
-->
# 用 MirrorPress 搭建 95% 自动化的个人多平台创作流

写完一篇技术文章后，真正让人放弃更新的往往不是写作本身，而是接下来 1 小时的机械劳动：给公众号调 CSS 样式、把外链全剥成脚注、给知乎单独换一套写法、给小红书裁 6 张 3:4 竖图并逐字排查限流禁词。

**MirrorPress** 是一套轻量、纯本地的开源多平台创作工作台，用「AI 规则 + 零依赖出图 + 安全推草稿」把这套重复工作压缩成 3 条命令。

## 核心工作流一览

| 阶段 | 传统手工流程 | MirrorPress 自动化流 |
| :--- | :--- | :--- |
| **一鱼三吃** | 手动复制粘贴改 3 遍 | 改一份 `source.md`，AI 按 `AGENTS.md` + Skill 自动派生 |
| **封面与卡片** | 开 Figma / 稿定一张张改字 | 纯标准库调本机 Chrome，10 秒渲染封面、架构图与 3:4 卡片 |
| **合规防封** | 肉眼排查小红书禁词与外链 | `check_post.py` 自动拦截红线词、超长标题与隐私词表 |
| **多端推稿** | 逐个后台传图排版粘文案 | `publish_drafts.py` 自动内联微信样式并推各端草稿箱 |

## 30 秒上手体验

```bash
# 1. 初始化一篇新文章（支持 tech / opensource / essay）
uv run --python 3.11 python scripts/new_post.py 2026-01-demo "我的第一篇文章" --type tech

# 2. 渲染全套封面、架构图、3:4 卡片与本地验收页
uv run --python 3.11 python scripts/render_post.py posts/2026-01-demo

# 3. 质检并推送草稿箱（只存草稿，人工核验后点发）
uv run --python 3.11 python scripts/publish_drafts.py posts/2026-01-demo
```

---

**参考地址（纯文本，可复制浏览器打开）**

- MirrorPress 开源仓库：`https://github.com/ericperfect/MirrorPress`

> 本文由 **MirrorPress** 示例工作流生成。
> 仓库地址可在公众号后台回复 **`GitHub`** 获取直达链接。
