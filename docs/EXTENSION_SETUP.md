# AgentPress 安装与双模式使用指南（GPL-3.0）

AgentPress 提供两种开箱即用的运行方式，均 **无需安装 Python、Node.js 或 Playwright**，且 **物理仅存草稿 / 填表，Cookie 与私有隐私词永不离开本机**。

---

## 模式一：浏览器零环境独立模式（面向所有创作者 / 网页大模型用户）

1. 安装 Chrome 扩展（二选一）：
   - **推荐（一键安装并自动更新）**：直接前往 **[Chrome 应用商店](https://chromewebstore.google.com/detail/jbmdbnlhddkagfbdmjkdeldhphppgmdj)** 点击「添加至 Chrome」（安装后可直接跳到第 4 步）；
   - **离线 / 开发者手动加载**：从 [GitHub Releases](https://github.com/ericperfect/AgentPress/releases) 下载 `agentpress-extension-v0.2.2.zip` 解压到本机任意文件夹（或克隆本仓库使用 `extension/` 目录）；
2. 打开 Chrome 地址栏输入 `chrome://extensions/`，开启右上角 **「开发者模式」**；
3. 点击 **「加载已解压的扩展程序」**，选择刚刚解压的文件夹（或本仓库 `extension/` 目录）；
4. 点击浏览器工具栏的 **AgentPress** 图标 → 点击 **「🎨 打开 1:1 多平台创作预览台」**；
   - 首次安装默认关闭「本地 MCP 桥接」，可纯独立使用且后台零多余报错；
   - 点击 Studio 顶部 **「⚙️ 品牌」** 可配置你的品牌名称、头像、标语及本地私有隐私屏蔽词（保存在浏览器 `chrome.storage.local`，不会读取仓库本地文件）；
5. 在 **「📝 源稿与导入」** 页签粘贴 1 份唯一源稿，勾选本次目标平台（当前内置微信公众号 / 知乎专栏 / 小红书图文，架构支持扩展更多平台）：
   - **本地规则模式**：点击 **「按规则生成多端草稿」**，纯前端规则引擎自动拆出各平台草稿与 3:4 卡片并跳转预览；
   - **AI 改写模式**：点击 **「复制 AI 改写提示词」**（含完整 AgentPress 工具用法 + 多平台规则 + 标准 JSON 协议 + 源稿），发给 DeepSeek / ChatGPT / Gemini / 豆包 / Claude 等任意网页 AI，将返回的 `json` 代码块粘贴到右侧点击 **「导入 JSON 并预览」**；
6. 切到 **「🎨 三风格对比」** 挑定视觉主题（赛博暗黑 / 极简苹果白 / 暖调杂志风），并在各平台 1:1 仿真预览框直接改字实时预览；
7. 确认顶部质检绿灯后点击 **「一键填入草稿箱 →」** 勾选目标平台填入，进入各平台后台直接点击发布即可。

---

## 模式二：本地 AI Harness / MCP 直连模式（仅 1 个 ~7MB 单文件 Go 桥）

适用于 **Codex / Gemini CLI / WorkBuddy / Antigravity / Cursor / Claude Code** 等支持 MCP 的本地客户端，让 AI 写完多平台成稿直接推入 Chrome 1:1 预览台。

### 1. 获取并启动本地 Go 桥（二选一，零 Python / 零 Node）

- **方式 A（推荐，直接下载预编译单文件，放任意固定目录即可运行）**：前往 [GitHub Releases](https://github.com/ericperfect/AgentPress/releases) 下载对应系统的单文件，**存到桌面 / 下载目录 / `~/bin` 等任意位置即可（完全独立，无需放进源码目录，配置自动保存在 `~/.agentpress/config.json`）**：
  - **Windows**：下载 `agentpress-bridge-windows-amd64.exe` → 临时体验直接双击即可；**推荐长期后台无黑框开机自启（无需管理员权限）**：在终端运行一次 `.\agentpress-bridge-windows-amd64.exe install`（卸载用 `uninstall`，停止用 `stop`，体检用 `doctor`）；
  - **macOS (Apple Silicon / Intel)**：下载 `agentpress-bridge-darwin-arm64`（或 `amd64`）→ `chmod +x ./agentpress-bridge-darwin-arm64 && ./agentpress-bridge-darwin-arm64 install`（注册用户级 LaunchAgent，前台运行用 `serve`）；
  - **Linux**：下载 `agentpress-bridge-linux-amd64` → `chmod +x ./agentpress-bridge-linux-amd64 && ./agentpress-bridge-linux-amd64 install`（注册 `systemd --user`，前台运行用 `serve`）。
- **方式 B（从源码编译，需 Go 1.24+）**：
  ```powershell
  # Windows (PowerShell)
  cd bridge; go build -ldflags="-s -w" -o ..\dist\agentpress-bridge.exe .; cd ..
  .\dist\agentpress-bridge.exe serve
  ```
  ```bash
  # macOS / Linux
  cd bridge && go build -ldflags="-s -w" -o ../dist/agentpress-bridge . && cd ..
  ./dist/agentpress-bridge serve
  ```

> 本地桥严格仅监听回环地址 `127.0.0.1:9533`。首次运行会在 `~/.agentpress/config.json` 自动生成强随机配对 Token；若 `9533` 端口被占用或想自定义端口，直接传入 `--port <1024-65535> --token <Token>`（均会自动持久化至 `config.json`，下次直接运行 `serve` 自动记住；也可通过环境变量 `AGENTPRESS_WS_PORT` / `AGENTPRESS_TOKEN` 临时覆盖）。扩展弹窗在未连上时也会自动给出带当前端口与 Token 的一键复制启动命令。

### 2. Chrome 扩展与本地桥配对

1. 点击浏览器工具栏 **AgentPress** 图标 → 开启 **「本地 MCP 桥接」**；
2. 粘贴终端打印的配对 Token → 点击 **「保存并重连」**，顶部状态灯变为绿色 **`MCP 已连`**（若浏览器扩展已有 Token，也可反过来启动时传 `agentpress-bridge serve --token <扩展Token>`）。

### 3. 接入你的本地 AI Harness（支持多客户端）

点击弹窗里的 **「复制 MCP JSON 配置」**，或按你使用的客户端直接配置 `http://127.0.0.1:9533/mcp`：

- **Antigravity / Cursor / WorkBuddy（Standard JSON）**：
  ```json
  {
    "mcpServers": {
      "agentpress": {
        "url": "http://127.0.0.1:9533/mcp",
        "headers": {
          "Authorization": "Bearer ap_your_local_token"
        }
      }
    }
  }
  ```
- **Codex CLI（`~/.codex/config.toml`）**：
  ```toml
  [mcp_servers.agentpress]
  url = "http://127.0.0.1:9533/mcp"
  http_headers = { Authorization = "Bearer ap_your_local_token" }
  ```
- **Claude Code**：
  ```bash
  claude mcp add --transport http agentpress http://127.0.0.1:9533/mcp \
    --header "Authorization: Bearer ap_your_local_token"
  ```
- **Gemini CLI（`~/.gemini/settings.json`）**：
  ```json
  {
    "mcpServers": {
      "agentpress": {
        "httpUrl": "http://127.0.0.1:9533/mcp",
        "headers": {
          "Authorization": "Bearer ap_your_local_token"
        }
      }
    }
  }
  ```

### 4. 全部 12 个仅草稿 MCP 工具（内置嵌入式 Skill，零额外安装）

- **内置规则按需读取**：`press_read_skill`（按 `workflow` / `platforms` / `cards` / `all` 纯本地秒回完整 SOP、三平台红线与 6 种卡片 Schema，配合 MCP `initialize.instructions` 握手指引，所有客户端不装外部 Skill 文件也能开箱即用）
- **状态、后台选项与质检**：`press_status` / `press_list_options` / `press_check_compliance`
- **1:1 终审台双向联动与一键同步**：`press_open_studio` / `press_get_studio_draft` / **`press_sync_studio_draft`**（作者确认后直接以浏览器原生 Canvas 导出高清封面与 3:4 卡片并填入所选平台草稿箱，无需先在磁盘生成 PNG）
- **单平台仅草稿直调**：`wechat_save_draft` / `wechat_set_keyword_reply` / `wechat_open_editor` / `zhihu_save_draft`（最多 3 话题）/ `xhs_fill_note`（原生 `target=image` 多图填表，严格 `fill_only` 尊重页面 closed Shadow DOM，填完自动滚到底部由人亲手点击「暂存离开」或「发布」）

可选增强：也可将仓库里的 [`.agents/skills/content-publish/SKILL.md`](../.agents/skills/content-publish/SKILL.md) 装到你的全局 skills 目录，进一步提高 Codex / Antigravity / Cursor 的流程触发稳定性。

---

## 打包 Chrome Web Store 发布包

```powershell
uv run --python 3.11 python scripts/pack_extension.py
```

自动校验 MV3 清单与安全边界，输出 `dist/agentpress-extension-v0.2.2.zip`，配套隐私声明见 [PRIVACY.md](../PRIVACY.md)。
