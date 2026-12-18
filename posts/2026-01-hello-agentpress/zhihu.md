# 我是如何用纯前端 Chrome MV3 + 7MB Go MCP 桥搭建本地 1:1 多平台终审台的？

对于兼职写技术内容的开发者来说，多平台同步最大的摩擦点并不是「写不出来」，而是写完之后长达 1 小时的排版、切图、风控排查，以及推完草稿箱后再逐个平台后台返工改字的消耗。

**AgentPress**（GNU GPL-3.0 开源：[https://github.com/ericperfect/AgentPress](https://github.com/ericperfect/AgentPress)）是一套 100% 本地闭环的多平台创作终审台与草稿箱助手，当前内置 **微信公众号 + 知乎专栏 + 小红书图文**，底层采用可扩展的平台注册架构，核心工程取舍非常克制：

| 维度 | 重型爬虫 / 云端排版方案 | AgentPress v0.2 方案 |
| :--- | :--- | :--- |
| **本地运行依赖** | 需安装 Python/Node 或数百 MB 浏览器内核 | 独立模式 0 Python / 0 Node；MCP 桥仅 1 个 ~7MB 单文件 Go 二进制 |
| **可视化出图** | 依赖外部无头渲染或在线设计工具 | 浏览器原生 Canvas 2D，同屏对比 3 套主题，导出双比例封面与 3:4 卡片 |
| **账号与数据安全** | 账号密码或草稿经第三方云端 | 100% 本机回环（`127.0.0.1`），最小域名权限，物理移除全部自动发布逻辑 |
| **合规与隐私防御** | 靠人工肉眼排查限流禁词与敏感词 | 封面、正文、HTML 与卡片全字段拦截禁词、本机路径、密钥与私有词表 |

## 工程闭环：从源稿到草稿箱

1. **纯浏览器独立模式**：加载 `extension/` 目录即可在 Studio 内完成源稿拆分、三风格对比、1:1 真机/桌面版心预览和一键填入草稿箱。
2. **本地 Harness / MCP 直连模式**：运行 `agentpress-bridge serve`（Streamable HTTP `http://127.0.0.1:9533/mcp`，Bearer Token + CSWSH 防御），AI 按标准 5 步调用 `press_status` → `press_list_options` → `press_check_compliance` → `press_open_studio` 推入本机终审台；经作者确认后再通过 `press_sync_studio_draft` 直接把浏览器 Canvas 导出的高清封面与卡片填入所选平台草稿箱。

```bash
# 从源码 5 秒编译单文件 Go MCP 桥（Go 1.24+，跨平台支持 Windows / macOS / Linux）
cd bridge && go build -ldflags="-s -w" -o ../dist/agentpress-bridge . && cd ..
./dist/agentpress-bridge serve
```

---

> 项目已开源（GNU GPL-3.0，创作者产出物 100% 豁免不传染）：[https://github.com/ericperfect/AgentPress](https://github.com/ericperfect/AgentPress)，欢迎 Star 或提 Issue 一起扩展更多平台适配器。
