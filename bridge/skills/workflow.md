# AgentPress 标准 5 步协作流程（MCP 内置总控 SOP）

> 本指引已直接内置于 7MB 单文件 Go MCP 桥（`agentpress-bridge`），无需额外安装外部 Skill 即可在任意目录、任意 MCP 客户端开箱执行。完整按需文档：`press_read_skill(topic="platforms")`（三平台规范与红线）、`press_read_skill(topic="cards")`（6 种 3:4 卡片与自由透传 JSON 协议）。

## 铁律边界（绝对禁止违反）

1. **物理仅存草稿（Draft-Only / Fill-Only）**：AgentPress 物理不含任何自动公开发布工具或按钮。所有同步操作止步于各平台草稿箱（小红书为原生多图页填完滚至底部待人工确认）。
2. **先终审确认，再填草稿箱**：**严禁未经用户明确确认就直接调用 `press_sync_studio_draft`、`wechat_save_draft`、`zhihu_save_draft` 或 `xhs_fill_note`**。必须先推入 `press_open_studio` 供用户预览确认，收到用户明确指令后再写入平台草稿箱。
3. **图文并茂与事实核验**：涉及开源项目或技术实操时先核验真实源码/文档，不编造参数与基准数据；公众号与知乎长文建议首屏（前 300 字内）配架构图/实拍图，整篇配 2–4 张正文插图并通过 `asset_paths` 透传；禁用「震惊」「吊打」「10倍效率」「彻底颠覆」「全网最强」等油腻营销词。
4. **隐私与本地安全**：绝不泄露用户真实姓名、公司名、内网地址、本机绝对路径（`C:\Users\...`）或真实密钥。

---

## 标准 5 步执行闭环

### 第 1 步：探查登录态与真实后台选项
调用 `press_status` 和 `press_list_options(platform="all")`，获取：
- 当前已注册平台与登录状态；
- 账号下真实存在的公众号合集、知乎专栏、小红书合集与官方活动名（**绝不编造不存在的后台选项**；不确定时留空 `""`）。

### 第 2 步：按题材选择平台并做「一源多端」改写
根据源稿题材确定 `targetPlatforms`（若用户指定了平台则以用户为准）：
- **开源项目发布 / AI 技术实战 / 工具评测**：默认全选 `["weixin", "zhihu", "xiaohongshu"]`；
- **个人感想 / 清醒杂谈 / 随笔**：默认跳过知乎，仅选 `["weixin", "xiaohongshu"]`。

按各平台规则差异化改写为统一 JSON（细节请调 `press_read_skill(topic="platforms")` 与 `press_read_skill(topic="cards")`）。

### 第 3 步：强制红线与隐私质检（0 ERROR 硬门禁）
调用 `press_check_compliance`，完整传入 `target_platforms`、`cover`、`wechat_*`、`zhihu_*`、`xhs_*` 与 `cards`：
- 必须返回 `passed: true` 且 `errorCount === 0`；
- 若命中任何 `ERROR`（如小红书超 20 字标题、网址/域名/导流禁词、公众号正文可点击外链、本机绝对路径、密钥或浏览器本地私有隐私词表），必须先修复并重检通过。

### 第 4 步：推入 AgentPress Studio 供用户 1:1 终审（此步不写入外部平台）
调用 `press_open_studio`，传入完整的 `{ sourceMarkdown, targetPlatforms, themeId, customTheme, cover, wechat, zhihu, xhs, asset_paths, platforms }`：
- 默认 `focus: false`（后台静默更新不抢用户焦点）；仅在用户要求立刻弹出浏览器看时传 `focus: true`；
- 若公众号/知乎正文或小红书 `showcase` 卡片引用了本地图片（如 `assets/arch.png`），务必同时传 `asset_paths: { "assets/arch.png": "<本机绝对路径>" }`，Go 桥会自动编码供 Studio 1:1 预览并在后续推草稿时自动上传至微信 CDN / 知乎 OSS；
- **停在这里向用户汇报摘要并等待明确确认**，切勿擅自推外部草稿箱。

### 第 5 步：获用户明确确认后，仅填入所选平台草稿箱
只有收到用户明确指令（如「确认推送草稿箱」「推给公众号和小红书」）后才执行：
1. **标准闭环（推荐，无需本地落盘 PNG）**：直接调用 `press_sync_studio_draft(platforms=[...])`，Studio 会按用户当前挑定的主题与微调文本实时用浏览器 Canvas 2D 导出封面与全部 3:4 卡片（含 `showcase` 展示卡）并自动上传正文插图，依次填入所选平台草稿箱；
2. **进阶直调（手头已有本地 PNG 路径）**：先调 `press_get_studio_draft` 同步用户微调后的终稿，再分别调 `wechat_save_draft`、`zhihu_save_draft`、`xhs_fill_note`（`image_paths` 必须非空）；
3. 汇报每个平台的草稿箱直达编辑链接与结果摘要，由用户人工复核后亲手点击发布。
