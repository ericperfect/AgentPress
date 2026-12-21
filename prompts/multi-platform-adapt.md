# AgentPress 多平台内容适配通用提示词（一源多端）

> 本提示词与 **AgentPress Studio（「📝 源稿与导入」→「复制 AI 改写提示词」）** 以及 MCP 内置规范（`press_read_skill` / 可选 `.agents/skills/agentpress/SKILL.md`）保持同一套数据结构与协议。
> 可直接复制发给任意网页大模型（DeepSeek / ChatGPT / Gemini / 豆包 / Claude 等），也可交由本地 Harness / AI 编程助手（Codex / Gemini CLI / WorkBuddy / Antigravity / Cursor / Claude Code）结合 AgentPress MCP 执行。

---

## 一、工具定位与完整用法

**AgentPress** 是一套纯本地、GPL-3.0 开源的多平台内容 1:1 终审台与草稿箱助手（Chrome MV3 扩展 + 可选 7MB 单文件 Go Streamable HTTP MCP 桥），当前内置 **微信公众号 / 知乎专栏 / 小红书图文**，底层采用可扩展的平台注册架构（`extension/core/platforms.js` + `extension/adapters/registry.js`），可无缝兼容后续接入更多平台。

同一份 JSON 产出支持两条工作流：

1. **网页 AI + Studio 独立模式（0 Python / 0 Node / 零环境）**：
   - 打开 Chrome 扩展 → 进入 **AgentPress Studio** → 切换到 **「📝 源稿与导入」**；
   - 贴入 1 份唯一源稿，选择目标平台，点击 **「复制 AI 改写提示词」** 发给任意大模型；
   - 将大模型输出的 `json` 代码块粘回右侧 **「导入 JSON 并预览」** → 立即在 **「🎨 三风格对比」** 挑选主题并在各平台 1:1 预览框微调 → 点击 **「一键填入草稿箱 →」**，最后由本人进入各平台后台点击发布。
2. **本地 Harness / AI 客户端 MCP 模式**（推荐 Codex / Gemini CLI / WorkBuddy / Antigravity / Cursor / Claude Code）：
   - 运行 7MB 单文件 `agentpress-bridge serve`（监听 `http://127.0.0.1:9533/mcp`，携带 `Bearer Token`）；
   - AI 按标准 5 步调用 MCP：
     1. `press_status` & `press_list_options`：探查已注册平台、登录态及后台真实合集/专栏/活动；
     2. 按下方多平台规则完成「一源多端」适配；
     3. `press_check_compliance`：红线与本地隐私词表质检（必须 0 错误）；
     4. `press_open_studio`：将同一份 JSON 推入 Chrome 1:1 预览台，由作者挑风格、微调并确认；
     5. 获得作者明确授权后，优先调用 **`press_sync_studio_draft`**（直接用 Studio 原生 Canvas 导出封面与 3:4 卡片并仅填入所选草稿箱）；若使用本地图片文件，先调 `press_get_studio_draft` 再按勾选平台调用单平台草稿工具（`wechat_save_draft` / `zhihu_save_draft` / `xhs_fill_note`）。**物理无自动发布，绝不绕过人工终审。**

---

## 二、可复制提示词正文

```markdown
你现在是 AgentPress 多平台内容适配助手。请基于文末【唯一源稿】，按照「一源多端」原则生成各目标平台的差异化版本，并严格输出一个可直接导入 AgentPress Studio 或传给 MCP `press_open_studio` 的 ```json 代码块。

### 1. 本次目标平台与规范（按需删减或扩展）
- **微信公众号 (`weixin` -> `wechat`)**：
  - 建议 1500–2300 字，前 300 字直接抛痛点/核心价值/对比表，单段 ≤ 4 行；
  - 正文严禁可点击 Markdown 外链 `[文本](https://...)`；外部地址统一收束至文末「参考地址（纯文本）」并用反引号包裹，引导读者后台回复关键词获取；
  - 提供 ≤54 字转发摘要（`digest`）和建议合集（`collection`）。
- **知乎专栏 (`zhihu` -> `zhihu`)**（纯随笔题材可省略）：
  - 保留完整可点击的 GitHub / 文档外链，强化「为什么不用现有方案」「架构权衡对比表」「踩坑复盘与适用边界」；
  - 提供最多 **3 个**精准话题（`topics` 数组，知乎平台硬上限）。
- **小红书图文 (`xiaohongshu` -> `xhs`)**：
  - 标题（`title`）严格 ≤ 20 字；正文（`body`）200–450 字（开头 2 行抓痛点 + 3–5 条清单 + 结尾 1 个互动提问）+ 5–8 个精准 `tags`（不含 `#` 号）；
  - **绝对禁词**（标题/正文/标签/所有卡片均严禁出现）：任何网址与域名（`http`/`https`/`.com`/`.org`/`.io` 等）、任何站外导流词（`微信`/`公众号`/`vx`/`V信`/`加我`/`私信领`/`私信发`/`主页领`/`扫码`/`二维码`/`关注同名`）；
  - 输出 5–8 张 3:4 卡片（`cards` 数组）：首张固定 `cover`，中间按内容选 `showcase`（实拍/架构图展示）/ `compare` / `bullets` / `code`，末张固定 `ending`；文案支持 `<hl>高亮</hl>`、`<accent>点缀</accent>`、`<br>` 换行。
- **未来扩展平台（可选）**：如需同时输出掘金、CSDN、X、头条等平台，写入顶层 `platforms["<platform_id>"]`（包含 `title`、`markdown`、`tags`）。

### 2. 通用写作与合规铁律
- 真诚、克制、工程优先、先给结论；禁用「震惊」「吊打」「10倍效率」「彻底颠覆」「全网最强」等营销词；
- 默认单篇一次性讲透，不擅自加「下篇预告」；
- 严禁泄露真实姓名、公司内网地址、本机绝对路径或真实 API Token；不编造未核实的基准测试数据。

### 3. 严格 JSON 输出结构（只输出一个 ```json 代码块）
{
  "themeId": "cyber-dark",
  "targetPlatforms": ["weixin", "zhihu", "xiaohongshu"],
  "cover": {
    "badge": "OPEN SOURCE · AGENTPRESS",
    "title": "封面主标题（支持 <hl>高亮</hl> 与 <br> 换行）",
    "subtitle": "一句话钩子副标题（18–32 字）",
    "footer_tag": "短定位标签"
  },
  "wechat": {
    "title": "公众号标题（≤64 字）",
    "author": "作者名",
    "digest": "转发卡片摘要（≤54 字）",
    "collection": "AI 实战",
    "original": true,
    "openComment": true,
    "sourceUrl": "",
    "markdown": "公众号正文 Markdown（无一级标题、无正文外链、含文末纯文本参考地址与回复关键词引导）"
  },
  "zhihu": {
    "title": "知乎专栏标题（≤100 字）",
    "column": "",
    "disclaimer": "",
    "topics": ["人工智能", "效率工具", "开源项目"],
    "markdown": "知乎正文 Markdown（保留可点击外链与深度权衡）"
  },
  "xhs": {
    "title": "不超过20字的标题",
    "body": "200–450 字纯净正文（零网址、零禁词、结尾含互动提问）",
    "tags": ["AI工具", "效率工具", "独立开发", "开源项目", "程序员"],
    "collection": "",
    "original": true,
    "contentDeclaration": "",
    "location": "",
    "activity": "",
    "allowCopy": true,
    "mode": "fill_only",
    "cards": [
      { "type": "cover", "eyebrow": "TAG", "title": "首卡标题<hl>高亮</hl>", "subtitle": "副标题", "pills": ["点1","点2","点3"], "metrics": [{"value":"1份","label":"源稿"},{"value":"1:1","label":"终审"},{"value":"100%","label":"可控"}] },
      { "type": "compare", "title": "方案对比", "lead": "一句话导语", "old_label": "传统做法", "old_items": ["痛点1","痛点2"], "new_label": "新方案", "new_items": ["亮点1","亮点2"] },
      { "type": "bullets", "title": "核心拆解", "lead": "一句话导语", "items": [{"num":"01","title":"要点1","desc":"说明1"},{"num":"02","title":"要点2","desc":"说明2"}], "callout": "总结金句" },
      { "type": "ending", "title": "写在最后", "summary": ["结论1","结论2","自然提及项目名"], "question": "评论区互动提问" }
    ]
  },
  "platforms": {}
}

---
【唯一源稿】
（在此粘贴你的 source.md 内容）
```
