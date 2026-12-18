/**
 * Xiaohongshu (小红书创作者平台) Adapter
 *
 * Uses a real Chrome tab on `https://creator.xiaohongshu.com/publish/publish?from=menu&target=image`
 * driven by `content/xhs_automator.js` so all image uploads and form submissions go through
 * Xiaohongshu's legitimate frontend signing stack (zero anti-bot signature reverse-engineering).
 */

import { closeTabQuietly, createError, findOrOpenTab, runInMainWorld, sleep } from "./common.js";

const XHS_LOGIN_URL = "https://creator.xiaohongshu.com/login";
const XHS_DRAFT_BOX_URL = "https://creator.xiaohongshu.com/new/note-manager";
const XHS_IMAGE_PUBLISH_URL =
  "https://creator.xiaohongshu.com/publish/publish?from=menu&target=image";

export async function checkAuth() {
  try {
    const resp = await fetch("https://creator.xiaohongshu.com/api/galaxy/user/info", {
      credentials: "include",
    });
    if (!resp.ok) {
      return { platform: "xiaohongshu", isAuthenticated: false, username: "", loginUrl: XHS_LOGIN_URL };
    }
    const json = await resp.json();
    const user = json?.data || {};
    const ok = Boolean(json?.success && (user.userId || user.redId || user.userName));
    return {
      platform: "xiaohongshu",
      isAuthenticated: ok,
      username: user.userName || user.nickname || "",
      userId: user.userId || user.redId || "",
      loginUrl: XHS_LOGIN_URL,
    };
  } catch (err) {
    return {
      platform: "xiaohongshu",
      isAuthenticated: false,
      username: "",
      error: String(err?.message || err),
      loginUrl: XHS_LOGIN_URL,
    };
  }
}

async function sendToXhsTab(tabId, message, retries = 8) {
  for (let i = 0; i < retries; i++) {
    try {
      const resp = await chrome.tabs.sendMessage(tabId, message);
      if (resp) return resp;
    } catch {
      // Content script may still be attaching after navigation or extension reload
      if (i === 0 || i === 2) {
        try {
          await chrome.scripting.executeScript({
            target: { tabId },
            files: ["content/xhs_automator.js"],
          });
        } catch {
          // ignore if already injected
        }
      }
      await sleep(700);
    }
  }
  throw createError(
    "XHS_CONTENT_SCRIPT_UNREACHABLE",
    "无法连接小红书发布页脚本，请确认已登录创作者后台并打开图文发布页。",
    XHS_IMAGE_PUBLISH_URL
  );
}

async function xhsPageProbeOptionsWorker() {
  const collections = [];
  const activities = [];
  const seenCol = new Set();
  const seenAct = new Set();
  const diagnostics = [];

  const addCol = (id, title) => {
    const t = String(title || "").trim();
    const cid = String(id || "").trim();
    if (!t || t.length > 50 || seenCol.has(cid || t)) return;
    seenCol.add(cid || t);
    collections.push({ id: cid, title: t });
  };
  const addAct = (title) => {
    const t = String(title || "").trim();
    if (!t || t.length < 3 || t.length > 40 || seenAct.has(t)) return;
    seenAct.add(t);
    activities.push(t);
  };

  // Same-origin read-only GET probes (zero signature spoofing, strictly creator.xiaohongshu.com session)
  const endpoints = [
    ["collection:creator", "/api/galaxy/creator/collection/list?page=1&page_size=50"],
    ["collection:note", "/api/galaxy/creator/note/collection/list?page=1&page_size=50"],
    ["collection:user", "/api/galaxy/user/note_collection/list?page=1&page_size=50"],
    ["notes:posted", "/api/galaxy/creator/note/user/posted?tab=0&page=0"],
    ["activity:list", "/api/galaxy/creator/activity/list?page=1&page_size=20"],
    ["activity:home", "/api/galaxy/creator/home/activity/list"],
  ];

  for (const [label, path] of endpoints) {
    try {
      const resp = await fetch(`https://creator.xiaohongshu.com${path}`, {
        credentials: "include",
      });
      const text = await resp.text();
      if (!text.trim().startsWith("{")) {
        diagnostics.push({ label, status: resp.status, nonJson: true });
        continue;
      }
      const json = JSON.parse(text);
      const dataKeys = json?.data && typeof json.data === "object" ? Object.keys(json.data).slice(0, 8) : [];
      diagnostics.push({ label, status: resp.status, code: json?.code, success: json?.success, dataKeys });

      const d = json?.data || {};
      const colList = d.collections || d.collection_list || d.album_list || (label.startsWith("collection:") ? d.list || d.items : []) || [];
      for (const item of Array.isArray(colList) ? colList : []) {
        addCol(item.id || item.collection_id || item.album_id, item.title || item.name || item.collection_name);
      }
      for (const n of Array.isArray(d.notes) ? d.notes : []) {
        const col = n?.collection || n?.note_collection || n?.album;
        if (col) addCol(col.id || col.collection_id, col.title || col.name);
        else if (n?.collection_name) addCol(n.collection_id || "", n.collection_name);
      }
      const actList = d.activities || d.activity_list || (label.startsWith("activity:") ? d.list || d.items : []) || [];
      for (const item of Array.isArray(actList) ? actList : []) {
        addAct(item.title || item.name || item.activity_name);
      }
    } catch (err) {
      diagnostics.push({ label, error: String(err?.message || err) });
    }
  }

  // Also capture sidebar links & recent API resource paths loaded by the creator SPA itself
  const sidebarLinks = Array.from(document.querySelectorAll("a[href]"))
    .map((a) => ({
      text: (a.textContent || "").trim().slice(0, 20),
      href: a.getAttribute("href") || "",
    }))
    .filter((x) => /活动|合集|笔记|管理/.test(x.text) || /activity|collection|note-manager/.test(x.href))
    .slice(0, 12);

  const apiResources = (performance?.getEntriesByType?.("resource") || [])
    .map((e) => e.name || "")
    .filter((u) => /xiaohongshu\.com\/.*(api|galaxy|edith|collection|activity|album)/i.test(u))
    .map((u) => u.replace(/\?.*$/, ""))
    .filter((v, i, a) => a.indexOf(v) === i)
    .slice(0, 15);

  return {
    collections,
    activities,
    sidebarLinks,
    apiResources,
    diagnostics,
  };
}

export async function listOptions() {
  const auth = await checkAuth();
  if (!auth.isAuthenticated) {
    throw createError("AUTH_REQUIRED", "小红书未登录，请先在 Chrome 登录创作者平台。", XHS_LOGIN_URL);
  }

  // Prefer an already-open publish page; otherwise reuse any creator.xiaohongshu.com tab or open publish page
  let tabObj = null;
  const existingPublish = await chrome.tabs.query({ url: "https://creator.xiaohongshu.com/publish/*" });
  if (existingPublish.length) {
    tabObj = { tab: existingPublish[0], created: false };
  } else {
    tabObj = await findOrOpenTab(
      "https://creator.xiaohongshu.com/*",
      XHS_IMAGE_PUBLISH_URL,
      { active: false }
    );
  }
  const { tab, created } = tabObj;

  try {
    await sleep(created ? 3200 : 800);
    const probe = await runInMainWorld(tab.id, xhsPageProbeOptionsWorker, []).catch(() => ({}));

    let domRes = {};
    if ((tab.url || "").includes("/publish")) {
      const resp = await sendToXhsTab(tab.id, { type: "xhs:list_options" }).catch(() => null);
      if (resp?.ok && resp.result) domRes = resp.result;
    }

    // Merge collections & activities from both DOM inspection and same-origin probe
    const collections = [];
    const seenCol = new Set();
    for (const c of [...(domRes.collections || []), ...(probe.collections || [])]) {
      const title = typeof c === "string" ? c : c?.title;
      const id = typeof c === "string" ? "" : c?.id || "";
      if (title && !seenCol.has(title)) {
        seenCol.add(title);
        collections.push({ id, title });
      }
    }

    const activities = Array.from(
      new Set([...(domRes.activities || []), ...(probe.activities || [])].filter(Boolean))
    ).slice(0, 12);

    return {
      username: auth.username,
      collections,
      activities,
      detectedControls: domRes.detectedControls || {},
      note:
        collections.length || activities.length
          ? "已从小红书创作者后台同步选项。"
          : "小红书图文页需上传图片后才渲染「加入合集/关联活动」控件；当前可直接手填合集名，推草稿上传完图后会自动匹配点选。",
      ...(!collections.length
        ? {
            diagnostics: probe.diagnostics || [],
            sidebarLinks: probe.sidebarLinks || [],
            apiResources: probe.apiResources || [],
          }
        : {}),
    };
  } finally {
    if (created) {
      await closeTabQuietly(tab.id);
    }
  }
}

export async function fillNote(params) {
  const auth = await checkAuth();
  if (!auth.isAuthenticated) {
    throw createError("AUTH_REQUIRED", "小红书未登录，请先在 Chrome 登录创作者平台。", XHS_LOGIN_URL);
  }

  // Strictly Fill-Only: respects Xiaohongshu's closed Shadow DOM on <xhs-publish-btn>
  // (never pierces closed Shadow DOM or auto-clicks publish/submit); keeps the filled page open
  // and scrolled cleanly to the bottom action bar for 1-click human confirmation (「暂存离开」 or 「发布」).
  const mode = "fill_only";

  const { tab } = await findOrOpenTab(null, XHS_IMAGE_PUBLISH_URL, {
    active: true,
    forceNew: true,
  });

  await sleep(1600);
  const currentTab = await chrome.tabs.get(tab.id);
  if ((currentTab.url || "").includes("/login")) {
    throw createError("AUTH_REQUIRED", "小红书登录态已过期，请重新扫码登录。", XHS_LOGIN_URL);
  }

  const resp = await sendToXhsTab(tab.id, {
    type: "xhs:fill_form",
    payload: {
      title: params.title || "",
      content: params.content || "",
      tags: params.tags || [],
      images: params.images || [],
      collection: params.collection || "",
      original: params.original,
      content_declaration: params.content_declaration || "",
      location: params.location || "",
      activity: params.activity || "",
      allow_copy: params.allow_copy,
      schedule_time: params.schedule_time || "",
      mode,
    },
  });

  if (!resp.ok) {
    throw createError(resp.code || "XHS_FILL_FAILED", resp.error || "小红书填表失败", XHS_IMAGE_PUBLISH_URL);
  }

  return {
    platform: "xiaohongshu",
    mode,
    tabId: tab.id,
    url: currentTab.url || XHS_IMAGE_PUBLISH_URL,
    draftBoxUrl: XHS_DRAFT_BOX_URL,
    ...resp.result,
  };
}
