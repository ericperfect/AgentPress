# AgentPress 统一 JSON 协议、6 种 3:4 卡片版式与 4 种自由透传

> 传给 `press_open_studio` 的标准数据结构，所有文本均支持 `<hl>主题高亮</hl>`、`<accent>暖色点缀</accent>` 与 `<br>` 手动换行。

## 一、`press_open_studio` 顶层结构

```json
{
  "sourceMarkdown": "# 原始唯一源稿 Markdown（可选）",
  "targetPlatforms": ["weixin", "zhihu", "xiaohongshu"],
  "themeId": "cyber-dark",
  "cover": {
    "badge": "OPEN SOURCE · AGENTPRESS",
    "title": "封面主标题支持 <hl>高亮词</hl><br>与手动换行",
    "subtitle": "一句话钩子副标题（建议 18–32 字）",
    "footer_tag": "底部左下角定位标签（可选，留空时回退品牌短副标）"
  },
  "wechat": {
    "title": "微信公众号标题（≤64 字）",
    "author": "署名（可选，默认取品牌名）",
    "digest": "微信转发卡片摘要（≤54 字）",
    "collection": "",
    "original": true,
    "openComment": true,
    "onlyFansComment": false,
    "canReward": false,
    "claimSourceType": "",
    "platformRecommend": true,
    "sourceUrl": "",
    "markdown": "公众号正文 Markdown（无 H1，零可点击外链，可用 ![说明](assets/arch.png) 引用插图）"
  },
  "zhihu": {
    "title": "知乎专栏标题（≤100 字）",
    "column": "",
    "disclaimer": "",
    "commentPermission": "anyone",
    "questionUrl": "",
    "scheduleTime": "",
    "topics": ["人工智能", "效率工具", "开源项目"],
    "markdown": "知乎正文 Markdown（保留可点击外链与对比表，可用 ![说明](assets/arch.png) 引用插图）"
  },
  "xhs": {
    "title": "严格不超过20字的标题",
    "body": "200–450 字纯净正文（不重复标题，零网址零导流禁词，结尾带互动提问）",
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
  "asset_paths": {
    "assets/arch.png": "/abs/path/to/arch.png"
  },
  "focus": false,
  "platforms": {}
}
```

---

## 二、4 种自由透传能力（不限于内置 3 套风格）

内置 3 套主题为 `cyber-dark`（赛博暗黑）、`apple-light`（极简苹果白）、`warm-editorial`（暖调杂志风）；同时支持 4 种自由透传：

1. **正文与展示卡插图映射（`asset_paths`）**：
   - 传 `"asset_paths": { "assets/arch.png": "/abs/path/arch.png" }`，Go 桥自动编码并注入 Studio，供公众号/知乎 1:1 预览与小红书 `showcase` 卡片直接显示，并在 `press_sync_studio_draft` 时自动上传替换至微信 CDN / 知乎 OSS。
2. **自定义封面与小红书原图直通**：
   - `cover.wechat_image_path` / `cover.zhihu_image_path`（本机绝对路径，Go 桥自动编码）或 `cover.wechatImage` / `cover.zhihuImage`（DataURL）；
   - `xhs.image_paths`（本机绝对路径数组）或 `xhs.customImages`（DataURL 数组）：实拍、AI 生图或自定义长图直接原样预览与填表。
3. **自定义配色主题（`customTheme`）**：
   - 传 `"themeId": "custom"` + `"customTheme": { "name": "主题名", "isDark": true, "bg": "#0B0F14", "surface": "#111927", "accent": "#22D3EE", "accent2": "#00F0B5", "text": "#E6EDF3" }`。
4. **自定义公众号内联 HTML（`wechat.content_html`）**：
   - 传 `wechat.content_html` 时，预览台与草稿箱原样呈现该 HTML（`press_check_compliance` 仍会扫描其非微信域名 `<a href>` 与隐私词）。

---

## 三、6 种内置 3:4 竖版卡片版式（`xhs.cards[].type`，导出 `1080×1440` PNG）

### 1. `cover`（封面卡，固定第 1 张）
```json
{
  "type": "cover",
  "eyebrow": "OPEN SOURCE · AGENTPRESS",
  "title": "写完 1 篇源稿<br>让 <hl>AI Agent</hl> 替你发多平台",
  "subtitle": "一句话痛点钩子（避免最后一行单字孤行）",
  "pills": ["关键词 1", "关键词 2", "关键词 3"],
  "metrics": [
    { "value": "1 份", "label": "唯一源稿" },
    { "value": "3 套", "label": "内置主题" },
    { "value": "100%", "label": "数据本地可控" }
  ]
}
```

### 2. `showcase`（产品实拍 / 架构图展示卡，图文并茂强烈推荐）
```json
{
  "type": "showcase",
  "title": "工作台实拍：<hl>三套主题</hl>同屏切换",
  "lead": "一句话交代截图核心价值",
  "image": "assets/studio-themes.png",
  "image_label": "AgentPress Studio · Theme Compare",
  "notes": [
    { "title": "亮点 1", "desc": "建议 24–30 字，排成工整 2 行无单字孤行" },
    { "title": "亮点 2", "desc": "建议 24–30 字，排成工整 2 行无单字孤行" }
  ]
}
```
> `image` 填写 `asset_paths` 中对应的相对键名（如 `assets/studio-themes.png`），Canvas 渲染时自动保持原图比例嵌进 macOS 风格窗框，不裁切不拉伸。

### 3. `compare`（旧痛点 vs 新解法对比卡）
```json
{
  "type": "compare",
  "title": "为什么改用 <hl>AI Agent</hl> 接管发文？",
  "lead": "一句话背景引导",
  "old_label": "传统多平台流程",
  "old_items": ["痛点 1", "痛点 2", "痛点 3"],
  "new_label": "更优闭环方案",
  "new_items": ["亮点 1", "亮点 2", "亮点 3"],
  "callout": "可选底部金句总结"
}
```

### 4. `bullets`（编号要点清单卡，建议 3–4 条）
```json
{
  "type": "bullets",
  "title": "核心设计拆解",
  "lead": "一句话导语",
  "items": [
    { "num": "01", "title": "要点标题", "desc": "简洁说明（1–2 行）" },
    { "num": "02", "title": "要点标题", "desc": "简洁说明（1–2 行）" }
  ],
  "callout": "可选底部收束金句"
}
```

### 5. `code`（终端 / 命令展示卡）
```json
{
  "type": "code",
  "title": "<hl>30 秒</hl>本机跑起来",
  "lead": "一句话说明",
  "terminal_title": "Terminal — AgentPress MCP",
  "code": "# 仅监听本地回环 127.0.0.1:9533\n./agentpress-bridge install",
  "notes": [
    { "title": "补充亮点 1", "desc": "简短说明" },
    { "title": "补充亮点 2", "desc": "简短说明" }
  ]
}
```

### 6. `ending`（总结 + 互动提问 + 品牌收尾卡，固定末页）
```json
{
  "type": "ending",
  "title": "写在最后",
  "summary": ["核心结论 1", "核心结论 2", "自然提及项目名（严禁网址）"],
  "question": "抛一个真诚问题引发评论区讨论"
}
```
> 末页品牌头像、名称、短副标与简介自动读取 Studio 顶部「⚙️ 品牌」本地配置，无需重复手写。
