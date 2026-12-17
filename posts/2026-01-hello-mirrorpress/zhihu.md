# 用 MirrorPress 搭建 95% 自动化的个人多平台创作流

对于兼职写技术内容的开发者来说，多平台同步最大的摩擦点并不是「写不出来」，而是写完之后长达 1 小时的排版、切图、风控排查与后台上传。

**MirrorPress**（MIT 开源：[https://github.com/ericperfect/MirrorPress](https://github.com/ericperfect/MirrorPress)）是一套开箱即用的个人技术自媒体多平台工作台，聚焦 **微信公众号 + 知乎 + 小红书** 三大阵地，核心工程取舍非常克制：

| 维度 | 重型自动化方案（Playwright 爬虫） | MirrorPress 方案 |
| :--- | :--- | :--- |
| **本地依赖** | 需下载数百 MB 浏览器内核与众多依赖 | 纯 Python 3.11+ 标准库，直接复用本机 Chrome/Edge |
| **账号安全** | 模拟点击极易触发风控滑块或改版失效 | WechatSync v2 本地扩展复用 Cookie，仅推草稿箱 |
| **品牌定制** | 样式与文案硬编码散落各处 | 单文件 `templates/brand/brand.json` 一处换肤 |
| **合规质检** | 依赖人工肉眼排查 | 自动拦截小红书禁词、公众号外链与私有隐私词表 |

## 三条命令跑通闭环

```bash
uv run --python 3.11 python scripts/new_post.py 2026-01-demo "我的第一篇文章" --type tech
uv run --python 3.11 python scripts/render_post.py posts/2026-01-demo
uv run --python 3.11 python scripts/publish_drafts.py posts/2026-01-demo
```

---

> 项目已开源（MIT）：[https://github.com/ericperfect/MirrorPress](https://github.com/ericperfect/MirrorPress)，欢迎 Star 或提 Issue 交流。
