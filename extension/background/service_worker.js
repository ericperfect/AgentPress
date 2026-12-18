/**
 * AgentPress MV3 Service Worker (Strictly Draft-Only / Fill-Only — GPL-3.0)
 *
 * Responsibilities:
 * 1. Maintain a resilient localhost WebSocket connection to `ws://127.0.0.1:<port>/ws?token=<token>`
 *    with 20-second heartbeat + chrome.alarms auto-reconnect.
 * 2. Route RPC commands from local Go Streamable-HTTP MCP bridge AND from built-in `studio.html`
 *    through the extensible platform adapter registry (`adapters/registry.js`) and pure JS cores.
 * 3. Strictly NO automated live publishing — all adapters stop at draft box or pre-filled review page.
 * 4. Keep all settings, brand config, privacy blocklist, and 50-entry audit log strictly local.
 */

import * as wechatAdapter from "../adapters/wechat.js";
import * as zhihuAdapter from "../adapters/zhihu.js";
import * as xhsAdapter from "../adapters/xhs.js";
import {
  checkAllPlatformsAuth,
  listAllPlatformsOptions,
  listRegisteredPlatformMeta,
} from "../adapters/registry.js";
import { checkBundle } from "../core/compliance.js";
import {
  compileWechatInlineHtml,
  compileZhihuHtml,
  extractTitleAndBody,
} from "../core/markdown.js";
import { parseImportedBundle } from "../core/splitter.js";

const DEFAULT_SETTINGS = {
  wsPort: 9533,
  token: "",
  mcpEnabled: false,
};

const ALARM_RECONNECT = "agentpress-ws-reconnect";
const HEARTBEAT_MS = 20_000;
const MAX_AUDIT_ENTRIES = 50;
const MAX_INBOX_DRAFTS = 30;

let ws = null;
let connectSeq = 0;
let heartbeatTimer = null;
let reconnectTimer = null;
let bridgeState = {
  connected: false,
  lastConnectedAt: null,
  lastError: "",
};

function generateToken() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return "ap_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function loadSettings() {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  const merged = { ...DEFAULT_SETTINGS, ...stored };
  if (!merged.token) {
    merged.token = generateToken();
    await chrome.storage.local.set({ token: merged.token });
  }
  return merged;
}

async function loadPrivacyBlocklist() {
  const { privacyBlocklist = "" } = await chrome.storage.local.get("privacyBlocklist");
  return String(privacyBlocklist || "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith("#"));
}

async function appendAudit(entry) {
  const { auditLog = [] } = await chrome.storage.local.get("auditLog");
  const next = [{ ts: new Date().toISOString(), ...entry }, ...auditLog].slice(0, MAX_AUDIT_ENTRIES);
  await chrome.storage.local.set({ auditLog: next });
}

function updateBadge(connected) {
  // Keep the cat mascot toolbar icon clean and unobstructed; indicate status in hover tooltip & popup.
  chrome.action.setBadgeText({ text: "" });
  chrome.action.setTitle({
    title: connected ? "AgentPress 创作助手（本地 MCP 已连）" : "AgentPress 创作助手",
  });
}

function sendWs(payload) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
    return true;
  }
  return false;
}

function stopHeartbeat() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

function startHeartbeat() {
  stopHeartbeat();
  heartbeatTimer = setInterval(() => {
    sendWs({ type: "ping", ts: Date.now() });
  }, HEARTBEAT_MS);
}

function detachAndCloseSocket(sock, code = 1000, reason = "replaced") {
  if (!sock) return;
  sock.onopen = null;
  sock.onmessage = null;
  sock.onerror = null;
  sock.onclose = null;
  try {
    sock.close(code, reason);
  } catch {
    // ignore
  }
}

function disconnectBridge() {
  connectSeq++;
  stopHeartbeat();
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  const prev = ws;
  ws = null;
  detachAndCloseSocket(prev, 1000, "disabled_by_user");
  bridgeState.connected = false;
  bridgeState.lastError = "";
  updateBadge(false);
}

function scheduleReconnect(delayMs = 5000) {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectBridge();
  }, delayMs);
}

async function connectBridge(force = false) {
  const mySeq = ++connectSeq;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  const settings = await loadSettings();
  if (mySeq !== connectSeq) return; // Superseded by a newer connect/disconnect call

  if (!settings.mcpEnabled && !force) {
    disconnectBridge();
    return;
  }
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    if (!force) return;
    const prev = ws;
    ws = null;
    stopHeartbeat();
    detachAndCloseSocket(prev, 1000, "reconnect_forced");
  }

  const manifest = chrome.runtime.getManifest();
  const url = `ws://127.0.0.1:${settings.wsPort}/ws?token=${encodeURIComponent(settings.token)}&ext_version=${encodeURIComponent(manifest.version)}`;

  let socket;
  try {
    socket = new WebSocket(url);
  } catch (err) {
    bridgeState.connected = false;
    bridgeState.lastError = String(err?.message || err);
    updateBadge(false);
    scheduleReconnect(6000);
    return;
  }

  ws = socket;

  socket.onopen = () => {
    if (socket !== ws) {
      detachAndCloseSocket(socket, 1000, "stale");
      return;
    }
    bridgeState.connected = true;
    bridgeState.lastConnectedAt = new Date().toISOString();
    bridgeState.lastError = "";
    updateBadge(true);
    startHeartbeat();
    sendWs({
      type: "hello",
      extensionVersion: manifest.version,
      mode: "draft_only",
    });
  };

  socket.onmessage = async (event) => {
    if (socket !== ws) return;
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }
    if (msg.type === "pong") return;
    if (msg.type === "ping") {
      sendWs({ type: "pong", ts: Date.now() });
      return;
    }
    if (msg.type === "rpc_request") {
      await handleRpcRequest(msg);
    }
  };

  socket.onerror = () => {
    if (socket !== ws) return;
    bridgeState.lastError = `无法连接 ws://127.0.0.1:${settings.wsPort}（请检查本地桥是否运行及 Token 是否一致）`;
  };

  socket.onclose = (ev) => {
    if (socket !== ws) return;
    stopHeartbeat();
    bridgeState.connected = false;
    updateBadge(false);
    ws = null;
    if (ev.code === 4001) {
      bridgeState.lastError = "Token 不匹配（4001）：请核对扩展弹窗与本地 agentpress-bridge 终端打印的 Token 是否一致";
    } else if (ev.code === 1000 && ev.reason === "disabled_by_user") {
      bridgeState.lastError = "";
      return;
    } else if (ev.code === 1006 || !bridgeState.lastError) {
      bridgeState.lastError = `未检测到本地桥或 Token 不匹配 (ws://127.0.0.1:${settings.wsPort}，独立使用 Studio 无需启动桥接)`;
    }
    scheduleReconnect(5000);
  };
}

function extractDraftTitle(bundle) {
  if (!bundle || typeof bundle !== "object") return "未命名稿件";
  return (
    bundle.wechat?.title ||
    bundle.zhihu?.title ||
    bundle.xhs?.title ||
    String(bundle.cover?.title || "").replace(/<[^>]+>/g, " ").trim() ||
    "未命名稿件"
  ).slice(0, 48);
}

async function recordInboxPush(draftBundle, origin = "mcp") {
  // Normalize snake_case / platforms.* / topics immediately so even cold-start Studio opening preserves 100% of fields
  let normalized = draftBundle;
  try {
    const parsed = parseImportedBundle(JSON.stringify(draftBundle), {});
    if (parsed.ok && parsed.draft) {
      normalized = parsed.draft;
    }
  } catch {
    // keep raw bundle if partial
  }
  const now = new Date().toISOString();
  const id = `draft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const record = {
    id,
    title: extractDraftTitle(normalized),
    origin,
    originLabel: origin === "mcp" ? "🤖 AI MCP 推送" : "📥 导入稿件",
    createdAt: now,
    updatedAt: now,
    unread: origin === "mcp",
    syncStatus: {},
    data: normalized,
  };
  const { studioDrafts = [] } = await chrome.storage.local.get("studioDrafts");
  const nextList = [record, ...studioDrafts].slice(0, MAX_INBOX_DRAFTS);
  await chrome.storage.local.set({
    studioDrafts: nextList,
    activeDraftId: id,
  });
  await chrome.storage.local.remove("studioDraft");
  return record;
}

async function recordPlatformSyncStatus(platformId, status, extra = {}) {
  const { studioDrafts = [], activeDraftId = "" } = await chrome.storage.local.get([
    "studioDrafts",
    "activeDraftId",
  ]);
  if (!Array.isArray(studioDrafts) || !studioDrafts.length) return;
  const idx = activeDraftId ? studioDrafts.findIndex((d) => d.id === activeDraftId) : 0;
  const targetIdx = idx >= 0 ? idx : 0;
  const now = new Date().toISOString();
  const target = { ...studioDrafts[targetIdx] };
  target.syncStatus = {
    ...(target.syncStatus || {}),
    [platformId]: {
      status,
      syncedAt: now,
      url: extra.url || "",
      error: extra.error || "",
    },
  };
  target.updatedAt = now;
  const nextList = [...studioDrafts];
  nextList[targetIdx] = target;
  await chrome.storage.local.set({ studioDrafts: nextList });

  // Notify any open Studio tab so Inbox badges update live
  const baseUrl = chrome.runtime.getURL("studio/studio.html");
  const tabs = await chrome.tabs.query({ url: `${baseUrl}*` });
  for (const tab of tabs) {
    try {
      await chrome.tabs.sendMessage(tab.id, {
        type: "studio:inbox_updated",
        activeDraftId: target.id,
        studioDrafts: nextList,
      });
    } catch {
      // ignore if tab not ready
    }
  }
}

async function applyBrandUpdateIfPresent(brandPatch) {
  if (!brandPatch || typeof brandPatch !== "object") return null;
  const allowedKeys = ["brand_name", "kicker_default", "tagline", "short_sub", "avatar_data_uri"];
  const cleaned = {};
  for (const k of allowedKeys) {
    if (typeof brandPatch[k] === "string" && brandPatch[k].trim()) {
      cleaned[k] = brandPatch[k].trim();
    }
  }
  if (!Object.keys(cleaned).length) return null;
  const { brandConfig = {} } = await chrome.storage.local.get("brandConfig");
  const nextBrand = { ...brandConfig, ...cleaned };
  await chrome.storage.local.set({ brandConfig: nextBrand });
  return nextBrand;
}

function hasDraftContent(obj) {
  if (!obj || typeof obj !== "object") return false;
  return Boolean(
    obj.sourceMarkdown ||
      obj.source_markdown ||
      obj.cover ||
      obj.wechat ||
      obj.zhihu ||
      obj.xhs ||
      obj.platforms ||
      obj.assets
  );
}

async function openOrFocusStudio(draftBundle = null, fromMcp = false, brandPatch = null, focus = false) {
  const updatedBrand = await applyBrandUpdateIfPresent(brandPatch);
  const actualDraft = hasDraftContent(draftBundle) ? draftBundle : null;
  let pushedRecord = null;
  if (actualDraft) {
    if (fromMcp) {
      pushedRecord = await recordInboxPush(actualDraft, "mcp");
    } else {
      await chrome.storage.local.set({ studioDraft: actualDraft });
    }
  }
  const baseUrl = chrome.runtime.getURL("studio/studio.html");
  const targetUrl = fromMcp && actualDraft ? `${baseUrl}?tab=compare` : baseUrl;
  const existing = await chrome.tabs.query({ url: `${baseUrl}*` });
  if (existing.length > 0) {
    const tab = existing[0];
    if (focus) {
      await chrome.tabs.update(tab.id, { active: true });
    }
    if (actualDraft || updatedBrand) {
      try {
        await chrome.tabs.sendMessage(tab.id, {
          type: "studio:hydrate",
          draft: actualDraft,
          record: pushedRecord,
          brand: updatedBrand,
          focusTab: fromMcp && actualDraft ? "compare" : "",
        });
      } catch {
        await chrome.tabs.reload(tab.id);
      }
    }
    return {
      opened: true,
      reused: true,
      focused: Boolean(focus),
      tabId: tab.id,
      url: targetUrl,
      draftId: pushedRecord?.id || null,
      brandUpdated: Boolean(updatedBrand),
    };
  }
  const tab = await chrome.tabs.create({ url: targetUrl, active: Boolean(focus) });
  return {
    opened: true,
    reused: false,
    focused: Boolean(focus),
    tabId: tab.id,
    url: targetUrl,
    draftId: pushedRecord?.id || null,
    brandUpdated: Boolean(updatedBrand),
  };
}

function normalizeWechatParams(params) {
  let title = params.title || "";
  let contentHtml = params.content_html || "";
  if (!contentHtml && params.markdown) {
    const parsed = extractTitleAndBody(params.markdown);
    if (!title && parsed.title) title = parsed.title;
    contentHtml = compileWechatInlineHtml(
      parsed.body,
      params.theme_id || "cyber-dark",
      params.custom_theme || params.customTheme || null
    );
  }
  return { ...params, title, content_html: contentHtml };
}

function normalizeZhihuParams(params) {
  let title = params.title || "";
  let contentHtml = params.content_html || "";
  if (!contentHtml && params.markdown) {
    const parsed = extractTitleAndBody(params.markdown);
    if (!title && parsed.title) title = parsed.title;
    contentHtml = compileZhihuHtml(parsed.body);
  }
  return { ...params, title, content_html: contentHtml };
}

async function syncStudioDraftViaPage(params = {}) {
  const baseUrl = chrome.runtime.getURL("studio/studio.html");
  let existing = await chrome.tabs.query({ url: `${baseUrl}*` });
  let tab = existing[0] || null;
  if (!tab) {
    tab = await chrome.tabs.create({ url: `${baseUrl}?tab=compare`, active: true });
    // Wait for freshly opened Studio tab to initialize listeners
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 4000);
      const listener = (tid, info) => {
        if (tid === tab.id && info.status === "complete") {
          clearTimeout(timer);
          chrome.tabs.onUpdated.removeListener(listener);
          setTimeout(resolve, 900);
        }
      };
      chrome.tabs.onUpdated.addListener(listener);
    });
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    let resp;
    try {
      resp = await chrome.tabs.sendMessage(tab.id, {
        type: "studio:sync_draft",
        platforms: Array.isArray(params.platforms) ? params.platforms : null,
      });
    } catch (err) {
      if (attempt === 3) throw err;
      await new Promise((r) => setTimeout(r, 800));
      continue;
    }
    if (resp && resp.ok) return resp.result;
    if (resp && resp.error) throw new Error(resp.error);
  }
  throw new Error("无法连接 Studio 页面执行草稿同步，请确认 AgentPress Studio 页面已打开");
}

async function dispatchRpc(method, params = {}) {
  switch (method) {
    case "press.status": {
      const platforms = await checkAllPlatformsAuth();
      return {
        extensionVersion: chrome.runtime.getManifest().version,
        capabilities: ["asset_paths", "brand_sync"],
        mode: "draft_only",
        registeredPlatforms: listRegisteredPlatformMeta(),
        platforms,
      };
    }

    case "press.list_options": {
      return await listAllPlatformsOptions(params.platform || "all");
    }

    case "press.check_compliance": {
      const customBlocklist = await loadPrivacyBlocklist();
      return checkBundle({
        cover: params.cover || null,
        wechatTitle: params.wechat_title || "",
        wechatDigest: params.wechat_digest || "",
        wechatMd: params.wechat_md || "",
        wechatHtml: params.wechat_html || "",
        zhihuTitle: params.zhihu_title || "",
        zhihuMd: params.zhihu_md || "",
        xhsTitle: params.xhs_title || "",
        xhsBody: params.xhs_body || "",
        xhsTags: params.xhs_tags || [],
        cards: params.cards || params.xhs_cards || [],
        targetPlatforms: params.target_platforms || params.targetPlatforms || null,
        extraPlatforms: params.platforms || null,
        customBlocklist: [...customBlocklist, ...(params.extra_blocklist || [])],
      });
    }

    case "press.open_studio": {
      const rawDraft = params.draft || params;
      const brandPatch = params.brand || params.brandConfig || null;
      const focus = Boolean(params.focus);
      return await openOrFocusStudio(rawDraft, true, brandPatch, focus);
    }

    case "press.sync_studio_draft":
      return await syncStudioDraftViaPage(params);

    case "press.get_studio_draft": {
      const { activeDraftId = "", studioDrafts = [] } = await chrome.storage.local.get([
        "activeDraftId",
        "studioDrafts",
      ]);
      const activeRec = studioDrafts.find((d) => d.id === activeDraftId) || studioDrafts[0] || null;
      return {
        draft: activeRec?.data || null,
        draftId: activeRec?.id || null,
        syncStatus: activeRec?.syncStatus || {},
        inboxCount: studioDrafts.length,
      };
    }

    case "wechat.save_draft": {
      try {
        const res = await wechatAdapter.saveDraft(normalizeWechatParams(params));
        await recordPlatformSyncStatus("weixin", "synced", { url: res?.editUrl || "" });
        return res;
      } catch (err) {
        await recordPlatformSyncStatus("weixin", "failed", { error: String(err?.message || err) });
        throw err;
      }
    }

    case "wechat.set_keyword_reply":
      return await wechatAdapter.setKeywordReply(params);

    case "wechat.open_editor":
      return await wechatAdapter.openEditor(params);

    case "zhihu.save_draft": {
      try {
        const res = await zhihuAdapter.saveDraft(normalizeZhihuParams(params));
        await recordPlatformSyncStatus("zhihu", "synced", { url: res?.editUrl || "" });
        return res;
      } catch (err) {
        await recordPlatformSyncStatus("zhihu", "failed", { error: String(err?.message || err) });
        throw err;
      }
    }

    case "xhs.fill_note": {
      try {
        const res = await xhsAdapter.fillNote(params);
        await recordPlatformSyncStatus("xiaohongshu", "synced", {
          url: res?.draftBoxUrl || res?.url || "",
        });
        return res;
      } catch (err) {
        await recordPlatformSyncStatus("xiaohongshu", "failed", { error: String(err?.message || err) });
        throw err;
      }
    }

    default: {
      const err = new Error(`不支持的 RPC 方法：${method}`);
      err.code = "METHOD_NOT_FOUND";
      throw err;
    }
  }
}

async function handleRpcRequest(msg) {
  const { id, method, params } = msg;
  const started = Date.now();
  try {
    const result = await dispatchRpc(method, params || {});
    sendWs({ type: "rpc_response", id, ok: true, result });
    if (method !== "press.status") {
      await appendAudit({
        method,
        title: params?.title || params?.keyword || params?.platform || "",
        ok: true,
        elapsedMs: Date.now() - started,
      });
    }
  } catch (err) {
    const errObj = {
      code: err?.code || "EXECUTION_ERROR",
      message: String(err?.message || err),
      hint: err?.hint || "",
    };
    sendWs({ type: "rpc_response", id, ok: false, error: errObj });
    await appendAudit({
      method,
      title: params?.title || params?.keyword || params?.platform || "",
      ok: false,
      error: errObj.message,
      elapsedMs: Date.now() - started,
    });
  }
}

// Internal messaging for Popup & Studio pages
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      if (message.type === "popup:get_state") {
        const settings = await loadSettings();
        const { auditLog = [] } = await chrome.storage.local.get("auditLog");
        sendResponse({
          ok: true,
          settings,
          bridge: bridgeState,
          version: chrome.runtime.getManifest().version,
          registeredPlatforms: listRegisteredPlatformMeta(),
          auditLog: auditLog.slice(0, 15),
        });
        return;
      }

      if (message.type === "popup:open_studio") {
        const res = await openOrFocusStudio(null, false, null, true);
        sendResponse({ ok: true, result: res });
        return;
      }

      if (message.type === "popup:check_auth") {
        const platforms = await checkAllPlatformsAuth();
        sendResponse({ ok: true, platforms, registeredPlatforms: listRegisteredPlatformMeta() });
        return;
      }

      if (message.type === "popup:save_settings") {
        const current = await loadSettings();
        const next = { ...current, ...(message.patch || {}) };
        await chrome.storage.local.set(next);
        if (!next.mcpEnabled) {
          disconnectBridge();
        } else if (message.reconnect || next.wsPort !== current.wsPort || next.token !== current.token || !bridgeState.connected) {
          await connectBridge(true);
        }
        sendResponse({ ok: true, settings: next, bridge: bridgeState });
        return;
      }

      if (message.type === "popup:regenerate_token") {
        const token = generateToken();
        await chrome.storage.local.set({ token });
        const settings = await loadSettings();
        if (settings.mcpEnabled) await connectBridge(true);
        sendResponse({ ok: true, token });
        return;
      }

      if (message.type === "popup:reconnect") {
        await connectBridge(true);
        sendResponse({ ok: true, bridge: bridgeState });
        return;
      }

      if (message.type === "popup:clear_audit") {
        await chrome.storage.local.set({ auditLog: [] });
        sendResponse({ ok: true });
        return;
      }

      if (message.type === "studio:rpc") {
        const started = Date.now();
        const result = await dispatchRpc(message.method, message.params || {});
        if (message.method !== "press.status" && message.method !== "press.list_options") {
          await appendAudit({
            method: `studio:${message.method}`,
            title: message.params?.title || "",
            ok: true,
            elapsedMs: Date.now() - started,
          });
        }
        sendResponse({ ok: true, result });
        return;
      }

      sendResponse({ ok: false, error: "Unknown message type" });
    } catch (err) {
      sendResponse({
        ok: false,
        code: err?.code || "ERROR",
        error: String(err?.message || err),
        hint: err?.hint || "",
      });
    }
  })();
  return true;
});

chrome.runtime.onInstalled.addListener(async () => {
  await loadSettings();
  chrome.alarms.create(ALARM_RECONNECT, { periodInMinutes: 0.5 });
  connectBridge();
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(ALARM_RECONNECT, { periodInMinutes: 0.5 });
  connectBridge();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_RECONNECT && !bridgeState.connected) {
    const settings = await loadSettings();
    if (settings.mcpEnabled) connectBridge();
  }
});

connectBridge();
