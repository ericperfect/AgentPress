const FALLBACK_PLATFORMS = [
  { id: "weixin", name: "微信公众号", loginUrl: "https://mp.weixin.qq.com/" },
  { id: "zhihu", name: "知乎", loginUrl: "https://zhuanlan.zhihu.com/write" },
  { id: "xiaohongshu", name: "小红书", loginUrl: "https://creator.xiaohongshu.com/login" },
];

let registeredPlatforms = [...FALLBACK_PLATFORMS];

function sendMsg(payload) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(payload, (resp) => resolve(resp || { ok: false }));
  });
}

function flashBtn(btn, text) {
  const old = btn.textContent;
  btn.textContent = text;
  setTimeout(() => (btn.textContent = old), 1300);
}

function buildBridgeCommand() {
  const rawPort = Number(document.getElementById("input-port")?.value);
  const port = Number.isInteger(rawPort) && rawPort >= 1024 && rawPort <= 65535 ? rawPort : 9533;
  const token = (document.getElementById("input-token")?.value || "").trim();
  const portPart = port !== 9533 ? ` --port ${port}` : "";
  const tokenPart = token ? ` --token ${token}` : "";
  return `agentpress-bridge serve${portPart}${tokenPart}`;
}

function renderBridgeState(bridge, enabled) {
  const pill = document.getElementById("conn-pill");
  const errEl = document.getElementById("conn-error");
  const errText = document.getElementById("conn-error-text");
  const cmdEl = document.getElementById("conn-cmd-preview");
  if (!enabled) {
    pill.textContent = "MCP 已关";
    pill.className = "pill offline";
    errEl.classList.add("hidden");
    return;
  }
  if (bridge?.connected) {
    pill.textContent = "MCP 已连";
    pill.className = "pill online";
    errEl.classList.add("hidden");
  } else {
    pill.textContent = "MCP 待连";
    pill.className = "pill offline";
    const port = Number(document.getElementById("input-port")?.value) || 9533;
    errText.textContent =
      bridge?.lastError || `未连接到 127.0.0.1:${port}，请用下方命令启动本地桥对齐端口与 Token：`;
    cmdEl.textContent = buildBridgeCommand();
    errEl.classList.remove("hidden");
  }
}

function renderAudit(items) {
  const ul = document.getElementById("audit-list");
  ul.innerHTML = "";
  if (!items || !items.length) {
    ul.innerHTML = '<li class="audit-empty">暂无操作记录</li>';
    return;
  }
  for (const item of items) {
    const li = document.createElement("li");
    if (!item.ok) li.className = "fail";
    const time = (item.ts || "").slice(11, 19);
    const label = `${item.ok ? "✓" : "✗"} ${item.method}${item.title ? " · " + item.title.slice(0, 14) : ""}`;
    li.innerHTML = `<span>${label}</span><span>${time}</span>`;
    ul.appendChild(li);
  }
}

function ensurePlatformRows(list) {
  if (Array.isArray(list) && list.length) registeredPlatforms = list;
  const container = document.getElementById("platform-list");
  container.innerHTML = registeredPlatforms
    .map(
      (p) => `
      <div class="plat-row" data-plat="${p.id}">
        <span class="plat-name">${p.name}</span>
        <span class="plat-status muted">检测中...</span>
      </div>`
    )
    .join("");
}

function renderPlatforms(platforms) {
  for (const plat of registeredPlatforms) {
    const row = document.querySelector(`.plat-row[data-plat="${plat.id}"]`);
    if (!row) continue;
    const el = row.querySelector(".plat-status");
    const info = platforms?.[plat.id];
    const loginUrl = info?.loginUrl || plat.loginUrl || "#";
    if (info?.isAuthenticated) {
      el.className = "plat-status ok";
      el.textContent = `✓ ${info.username || "已登录"}`;
    } else {
      el.className = "plat-status no";
      el.innerHTML = `✗ 未登录 <a href="${loginUrl}" target="_blank">去登录</a>`;
    }
  }
}

async function refreshAuth() {
  ensurePlatformRows(registeredPlatforms);
  const resp = await sendMsg({ type: "popup:check_auth" });
  if (resp.ok) {
    if (resp.registeredPlatforms) ensurePlatformRows(resp.registeredPlatforms);
    renderPlatforms(resp.platforms);
  }
}

async function init() {
  const state = await sendMsg({ type: "popup:get_state" });
  if (state.ok) {
    document.getElementById("ver").textContent = `v${state.version}`;
    document.getElementById("input-port").value = state.settings.wsPort || 9533;
    document.getElementById("input-token").value = state.settings.token || "";
    document.getElementById("toggle-mcp").checked = state.settings.mcpEnabled !== false;
    renderBridgeState(state.bridge, state.settings.mcpEnabled !== false);
    renderAudit(state.auditLog);
    if (state.registeredPlatforms) ensurePlatformRows(state.registeredPlatforms);
  }

  document.getElementById("btn-open-studio").addEventListener("click", async () => {
    await sendMsg({ type: "popup:open_studio" });
    window.close();
  });

  document.getElementById("btn-copy-token").addEventListener("click", async (e) => {
    const token = document.getElementById("input-token").value;
    await navigator.clipboard.writeText(token);
    flashBtn(e.currentTarget, "已复制");
  });

  document.getElementById("btn-copy-bridge-cmd").addEventListener("click", async (e) => {
    await navigator.clipboard.writeText(buildBridgeCommand());
    flashBtn(e.currentTarget, "✓ 已复制");
  });

  for (const id of ["input-port", "input-token"]) {
    document.getElementById(id).addEventListener("input", () => {
      const cmdEl = document.getElementById("conn-cmd-preview");
      if (cmdEl) cmdEl.textContent = buildBridgeCommand();
    });
  }

  document.getElementById("btn-copy-mcp-json").addEventListener("click", async (e) => {
    const rawPort = Number(document.getElementById("input-port").value);
    const port = Number.isInteger(rawPort) && rawPort >= 1024 && rawPort <= 65535 ? rawPort : 9533;
    const token = document.getElementById("input-token").value.trim();
    const snippet = {
      mcpServers: {
        agentpress: {
          url: `http://127.0.0.1:${port}/mcp`,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    };
    await navigator.clipboard.writeText(JSON.stringify(snippet, null, 2));
    flashBtn(e.currentTarget, "✓ 已复制 JSON");
  });

  document.getElementById("btn-regen-token").addEventListener("click", async () => {
    const resp = await sendMsg({ type: "popup:regenerate_token" });
    if (resp.ok) {
      document.getElementById("input-token").value = resp.token;
      const cmdEl = document.getElementById("conn-cmd-preview");
      if (cmdEl) cmdEl.textContent = buildBridgeCommand();
    }
  });

  document.getElementById("toggle-mcp").addEventListener("change", async (e) => {
    const enabled = e.currentTarget.checked;
    const resp = await sendMsg({
      type: "popup:save_settings",
      patch: { mcpEnabled: enabled },
      reconnect: enabled,
    });
    if (resp.ok) {
      setTimeout(async () => {
        const s = await sendMsg({ type: "popup:get_state" });
        if (s.ok) renderBridgeState(s.bridge, enabled);
      }, 500);
    }
  });

  document.getElementById("btn-save-conn").addEventListener("click", async (e) => {
    const rawPort = Number(document.getElementById("input-port").value);
    const port = Number.isInteger(rawPort) && rawPort >= 1024 && rawPort <= 65535 ? rawPort : 9533;
    document.getElementById("input-port").value = port;
    const token = document.getElementById("input-token").value.trim();
    const enabled = document.getElementById("toggle-mcp").checked;
    await sendMsg({
      type: "popup:save_settings",
      patch: { wsPort: port, mcpEnabled: enabled, ...(token ? { token } : {}) },
      reconnect: true,
    });
    flashBtn(e.currentTarget, "✓ 已保存");
    setTimeout(async () => {
      const s = await sendMsg({ type: "popup:get_state" });
      if (s.ok) renderBridgeState(s.bridge, enabled);
    }, 600);
  });

  document.getElementById("btn-refresh-auth").addEventListener("click", refreshAuth);
  document.getElementById("btn-clear-audit").addEventListener("click", async () => {
    await sendMsg({ type: "popup:clear_audit" });
    renderAudit([]);
  });

  await refreshAuth();
}

init();
