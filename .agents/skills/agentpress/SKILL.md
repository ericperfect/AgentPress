---
name: agentpress
description: >-
  Trigger and enforce the AgentPress MCP + Chrome Extension multi-platform
  draft-only publishing workflow (WeChat Official Account, Zhihu Column,
  Xiaohongshu image notes, and extensible platforms). Use whenever the user
  asks to adapt one draft for multiple platforms, preview layouts or 3:4 cards
  in AgentPress Studio (`press_open_studio`), run compliance checks
  (`press_check_compliance`), or safely populate platform draft boxes via the
  `agentpress` MCP server.
---

# AgentPress 多平台发稿总控 Skill (`agentpress`)

本 Skill 搭配 **AgentPress Chrome 扩展 + `agentpress` MCP 服务** 使用，可单独复制到任意全局 Skills 目录或工作区独立生效。完整平台硬红线、6 种 3:4 卡片 Schema 与 4 种透传协议由 `agentpress` MCP 内置维护，通过 `press_read_skill` 按需读取，避免双份漂移。

## 不可逾越的 3 条铁律

1. **物理仅存草稿（Draft-Only / Fill-Only）**：所有同步操作止步于平台草稿箱或填完留页待人工确认，绝不自动公开发布。
2. **先预览终审，再写草稿箱**：必须先通过 `press_open_studio` 推入本机预览台汇报结果；**未经用户明确同意，严禁调用 `press_sync_studio_draft`、`wechat_save_draft`、`zhihu_save_draft` 或 `xhs_fill_note`**。
3. **零编造与零隐私泄露**：合集、专栏与活动名必须来自 `press_list_options`，不确定时留空 `""`；严禁泄露真实姓名、公司名、内网地址、本机绝对路径或真实密钥。

## 标准 5 步执行流

1. **探查连接与后台真实选项**：
   - 调用 `press_status` 和 `press_list_options(platform="all")`，确认已注册平台、登录状态以及真实合集 / 专栏 / 活动名。
   - 若 `agentpress` MCP 不可用或 Chrome 扩展离线，先停下提示用户检查 AgentPress 扩展与本地 `agentpress-bridge` 连接状态，不要跳过直接瞎猜。
2. **按需拉取内置最新规范并改写**：
   - 调用 `press_read_skill(topic="platforms")`（平台硬红线与默认建议）和 `press_read_skill(topic="cards")`（统一 JSON 协议、6 种卡片含 `showcase`、以及 `asset_paths` / 原图 / 自定义主题 / 自定义 HTML 透传）。
   - **平台硬红线必须严格遵守**；字数、语气、是否发某平台等偏好，若用户有明确要求则以用户为准。
3. **强制红线与隐私质检（0 ERROR 门禁）**：
   - 调用 `press_check_compliance`（完整传入 `target_platforms`、`cover`、`wechat_*`、`zhihu_*`、`xhs_*` 与 `cards`）。
   - 必须返回 `passed: true` 且 `errorCount === 0` 才能进入下一步；命中任意 `ERROR` 先修复重检。
4. **推入 Studio 1:1 预览并等待确认（不写外部平台）**：
   - 调用 `press_open_studio` 推送完整草稿包（默认 `focus: false` 后台静默更新；本地正文/展示插图通过 `asset_paths` 透传）。
   - 向用户汇报各平台标题、摘要、配图/卡片清单与质检结果，**在此停下等待用户明确确认**。
5. **获明确确认后写入所选平台草稿箱**：
   - **标准闭环（推荐）**：调用 `press_sync_studio_draft(platforms=[...])`，由 Studio 原生 Canvas 2D 实时导出封面与全部 3:4 PNG 并自动上传正文插图；
   - **已有本地 PNG 路径时**：先调 `press_get_studio_draft` 同步用户在 Studio 中的微调，再按确认平台调用 `wechat_save_draft` / `zhihu_save_draft` / `xhs_fill_note`；
   - 返回各平台草稿直达链接与填表结果摘要，交由用户人工复核后点击发布。
