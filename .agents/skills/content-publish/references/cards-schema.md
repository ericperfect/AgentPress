# `xhs/cards.json` 卡片与封面结构速查

`scripts/render_post.py` 读取 `templates/brand/brand.json` 与 `posts/<slug>/xhs/cards.json`，渲染全套小红书 3:4 竖版 PNG 卡片（`1080×1440`）、公众号封面（`1800×766`, 2.35:1）、知乎封面（`1600×900`, 16:9），同时自动将 `posts/<slug>/assets/*.html` 架构图渲染为同名 PNG。

## 顶层字段

```json
{
  "kicker": "MIRRORPRESS · AI TECH",
  "post_type": "opensource",
  "xhs_title": "不超过20字的小红书标题",
  "wechat_summary": "一句话微信转发卡片摘要（建议 ≤54 字）",
  "wechat_collection": "独立造物",
  "zhihu_topics": ["人工智能", "MCP", "Obsidian", "开源项目", "独立开发"],
  "covers": {
    "badge": "OPEN SOURCE · MCP",
    "title": "主标题支持 <hl>冰青渐变高亮</hl> 与 <br> 换行",
    "subtitle": "一句话副标题钩子（建议 18–28 字）",
    "footer_tag": "底部右侧短标签"
  },
  "cards": [ ... ]
}
```

- **排版行内标签**：任意文本字段均支持 `<hl>...</hl>`（冰青渐变高亮）、`<accent>...</accent>`（暖橙点缀）和 `<br>`（手动换行），其余字符自动 HTML 转义。
- **合规硬约束**：`xhs_title` 与 `cards` 数组中**严禁出现任何 URL、域名或站外导流词**（会被 `check_post.py` 拦截）；`xhs_title` 严格 **≤ 20 字**。
- **`post_type` 题材值**：`tech`（技术实战三端）| `opensource`（开源首发三端+问答+周刊）| `essay`（个人感想仅公众号+小红书）。

## 5 种内置卡片版式 (`type`)

### 1. `cover`（封面卡，固定第 1 张）
```json
{
  "type": "cover",
  "eyebrow": "AI 技术 · 独立造物",
  "title": "大标题支持<hl>高亮词</hl>",
  "subtitle": "一句话痛点钩子",
  "pills": ["关键词 1", "关键词 2", "关键词 3"],
  "metrics": [
    { "value": "0 依赖", "label": "纯标准库无头出图" },
    { "value": "10 秒", "label": "全套资产自动生成" },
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
    { "num": "01", "title": "要点标题", "desc": "简洁说明（控制在 1–2 行）" }
  ],
  "callout": "可选底部收束金句"
}
```

### 4. `code`（暗黑终端 / 命令展示卡）
```json
{
  "type": "code",
  "title": "<hl>30 秒</hl>本机跑起来",
  "lead": "一句话说明",
  "terminal_title": "PowerShell — demo",
  "code": "# 注释行自动渲染为柔和灰\nuv run --python 3.11 python scripts/render_post.py posts/demo",
  "notes": [
    { "title": "补充亮点 1", "desc": "简短说明" },
    { "title": "补充亮点 2", "desc": "简短说明" }
  ]
}
```

### 5. `ending`（总结 + 互动提问 + 品牌收尾卡，固定末页）
```json
{
  "type": "ending",
  "title": "写在最后",
  "summary": ["核心结论 1", "核心结论 2", "自然提及项目名（无链接）"],
  "question": "抛一个真诚问题引发评论区讨论"
}
```
（末页品牌头像、名称与标语自动读取 `templates/brand/brand.json`，无需在每篇稿件中重复硬编码。）
