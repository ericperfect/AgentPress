# AgentPress 一源多端 JSON 协议与 3:4 卡片版式速查

本数据结构同时被以下 3 处共用，保证**网页 AI、本地 Harness MCP 与 Studio 预览台 100% 互通**：
1. Studio「📝 源稿与导入」页签的 **「导入 JSON 并预览」**；
2. MCP 工具 **`press_open_studio`** 的入参及 **`press_get_studio_draft`** 的返回值；
3. 浏览器原生 **Canvas 2D 渲染引擎**（`extension/core/renderer.js`），零 Python / 零 Playwright 实时渲染 3 套视觉主题（`cyber-dark` / `apple-light` / `warm-editorial`）的双比例封面与 3:4 高清卡片。

---

## 一、顶层多平台草稿协议（Extensible Bundle Schema）

```json
{
  "themeId": "cyber-dark",
  "targetPlatforms": ["weixin", "zhihu", "xiaohongshu"],
  "cover": {
    "badge": "OPEN SOURCE · AGENTPRESS",
    "title": "封面主标题支持 <hl>高亮词</hl> 与 <br> 手动换行",
    "subtitle": "一句话钩子副标题（建议 18–32 字）",
    "footer_tag": "底部右侧短定位标签"
  },
  "wechat": {
    "title": "微信公众号标题（≤64 字）",
    "author": "品牌署名",
    "digest": "微信转发卡片摘要（≤54 字）",
    "collection": "",
    "original": true,
    "openComment": true,
    "onlyFansComment": false,
    "canReward": false,
    "claimSourceType": "",
    "platformRecommend": true,
    "sourceUrl": "",
    "markdown": "公众号正文 Markdown（无一级标题，正文零可点击外链，文末纯文本参考地址 + 回复关键词引导）"
  },
  "zhihu": {
    "title": "知乎专栏标题（≤100 字）",
    "column": "",
    "disclaimer": "",
    "commentPermission": "anyone",
    "questionUrl": "",
    "topics": ["人工智能", "效率工具", "开源项目"],
    "markdown": "知乎正文 Markdown（保留可点击外链、方案对比表与工程权衡）"
  },
  "xhs": {
    "title": "严格不超过20字的标题",
    "body": "200–450 字纯净正文（零网址、零站外导流禁词、不重复标题、结尾含互动提问）",
    "tags": ["AI工具", "效率工具", "独立开发", "开源项目", "程序员"],
    "collection": "",
    "original": true,
    "contentDeclaration": "",
    "location": "",
    "activity": "",
    "allowCopy": true,
    "scheduleTime": "",
    "mode": "fill_only",
    "cards": [ ... ]
  },
  "platforms": {}
}
```

- **可扩展平台映射 (`platforms`)**：为后续新增平台（如 `juejin`、`csdn`、`x`、`toutiao`）预留的标准扩展位，格式为 `platforms["<platform_id>"] = { title, markdown, tags, ... }`。
- **可选自由透传能力（不限于内置 3 套模板）**：
  - `themeId: "custom"` + `customTheme: { name, isDark, bg, surface, accent, accent2, text, canvas?, wechat? }`：动态自定义配色方案；
  - `wechat.content_html`：直接透传自定义公众号内联 HTML（预览台与草稿箱原样呈现，随时可一键切回 Markdown 排版）；
  - `cover.wechat_image_path` / `cover.zhihu_image_path` / `xhs.image_paths`（经 MCP Go 桥自动编码）或 `cover.wechatImage` / `cover.zhihuImage` / `xhs.customImages`（DataURL）：直接用原图进行 1:1 预览与草稿箱推送。
- **行内富文本标记**：封面标题与卡片文案均支持 `<hl>...</hl>`（主题主高亮色）、`<accent>...</accent>`（主题点缀色）与 `<br>`（手动换行）。
- **知乎话题上限**：知乎平台每篇文章硬性限制最多 **3 个**话题（超过 3 个会被截断，避免写 4–5 个触发 403）；`zhihu.column`、`wechat.collection`、`xhs.collection` / `activity` 建议先通过 `press_list_options`（或 Studio 顶部「同步选项」）拉取后台真实名称，不确定时留空 `""`。
- **小红书填表留页说明**：小红书将底部提交栏（`暂存离开` / `发布`）封装在 `closed` Shadow DOM 内以防自动化误发；AgentPress 严守安全边界绝不穿透，统一使用 `mode: "fill_only"`（全项自动填好后滚动到底部提交区，供创作者扫一眼亲手点「暂存离开」或「发布」，支持同时填写 `scheduleTime: "YYYY-MM-DD HH:mm"`）；`contentDeclaration` 对应官网真实 4 项文案：`笔记含AI合成内容` / `虚构演绎，仅供娱乐` / `内容包含营销广告` / `内容来源声明`。
- **合规硬红线**：`xhs.title`、`xhs.body`、`xhs.tags` 以及 `xhs.cards` 数组内**严禁出现任何 URL / 域名或站外导流禁词**；`xhs.title` 严格 **≤ 20 字**。

---

## 二、5 种内置 3:4 竖版卡片版式（`xhs.cards[].type`，输出 `1080×1440` PNG）

### 1. `cover`（封面卡，固定第 1 张）
```json
{
  "type": "cover",
  "eyebrow": "OPEN SOURCE · AGENTPRESS",
  "title": "大标题支持<hl>高亮词</hl><br>与手动换行",
  "subtitle": "一句话痛点钩子",
  "pills": ["关键词 1", "关键词 2", "关键词 3"],
  "metrics": [
    { "value": "1 份", "label": "唯一源稿" },
    { "value": "3 套", "label": "内置高级主题" },
    { "value": "100%", "label": "数据本地可控" }
  ]
}
```

### 2. `compare`（旧痛点 vs 新解法对比卡）
```json
{
  "type": "compare",
  "title": "为什么不用<hl>传统方案</hl>？",
  "lead": "一句话背景引导",
  "old_label": "常见痛点",
  "old_items": ["痛点 1", "痛点 2", "痛点 3"],
  "new_label": "更优解法",
  "new_items": ["亮点 1", "亮点 2", "亮点 3"],
  "callout": "可选底部金句总结"
}
```

### 3. `bullets`（编号要点清单卡，建议 3–4 条）
```json
{
  "type": "bullets",
  "title": "核心设计拆解",
  "lead": "一句话导语",
  "items": [
    { "num": "01", "title": "要点标题", "desc": "简洁说明（控制在 1–2 行）" },
    { "num": "02", "title": "要点标题", "desc": "简洁说明（控制在 1–2 行）" }
  ],
  "callout": "可选底部收束金句"
}
```

### 4. `code`（终端 / 命令展示卡）
```json
{
  "type": "code",
  "title": "<hl>30 秒</hl>本机跑起来",
  "lead": "一句话说明",
  "terminal_title": "Terminal — agentpress",
  "code": "# 仅监听本地回环 127.0.0.1:9533\n./agentpress-bridge serve",
  "notes": [
    { "title": "补充亮点 1", "desc": "简短说明" },
    { "title": "补充亮点 2", "desc": "简短说明" }
  ]
}
```

### 5. `showcase`（产品实拍 / 架构图展示卡，图文并茂推荐）
```json
{
  "type": "showcase",
  "title": "工作台实拍：<hl>三套主题</hl>同屏切换",
  "lead": "一句话交代截图核心价值",
  "image": "assets/studio-themes.png",
  "image_label": "AgentPress · Live Showcase",
  "notes": [
    { "title": "亮点 1", "desc": "简短说明（控制在 1–2 行）" },
    { "title": "亮点 2", "desc": "简短说明（控制在 1–2 行）" }
  ]
}
```
> `image` 填 `asset_paths` 中对应的相对键名（如 `assets/studio-themes.png`），Studio 与导出 PNG 时会自动保持原图比例嵌框渲染。

### 6. `ending`（总结 + 互动提问 + 品牌收尾卡，固定末页）
```json
{
  "type": "ending",
  "title": "写在最后",
  "summary": ["核心结论 1", "核心结论 2", "自然提及项目名（严禁网址）"],
  "question": "抛一个真诚问题引发评论区讨论"
}
```
> 末页品牌头像、名称与个人简介自动读取 Studio 顶部 **「⚙️ 品牌」** 的本地配置（存于 `chrome.storage.local`），无需在每篇稿件中重复填写。
