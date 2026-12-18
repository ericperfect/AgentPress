/**
 * AgentPress Service Worker Platform Adapter Registry (Strictly Draft-Only / Fill-Only)
 *
 * Binds platform metadata (`core/platforms.js`) to concrete Chrome-runtime adapters.
 * To add a new platform adapter:
 *   1. Implement `checkAuth()`, `listOptions()`, and a draft-only save/fill function in `adapters/<id>.js`.
 *   2. Register its metadata in `core/platforms.js` and bind it here via `registerAdapter()`.
 */

import * as wechatAdapter from "./wechat.js";
import * as zhihuAdapter from "./zhihu.js";
import * as xhsAdapter from "./xhs.js";
import { getPlatform, listPlatforms } from "../core/platforms.js";

const adapterMap = new Map([
  ["weixin", wechatAdapter],
  ["zhihu", zhihuAdapter],
  ["xiaohongshu", xhsAdapter],
]);

export function registerAdapter(platformId, adapterImpl) {
  adapterMap.set(String(platformId).toLowerCase(), adapterImpl);
}

export function getAdapter(platformId) {
  const meta = getPlatform(platformId);
  const key = meta ? meta.id : String(platformId || "").toLowerCase();
  return adapterMap.get(key) || null;
}

export function listRegisteredPlatformMeta() {
  return listPlatforms()
    .filter((p) => adapterMap.has(p.id))
    .map((p) => ({
      id: p.id,
      draftKey: p.draftKey,
      name: p.name,
      shortName: p.shortName,
      icon: p.icon,
      loginUrl: p.loginUrl,
      draftMethod: p.draftMethod,
      mcpTool: p.mcpTool,
      mode: "draft_only",
    }));
}

export async function checkAllPlatformsAuth() {
  const metas = listRegisteredPlatformMeta();
  const settled = await Promise.allSettled(
    metas.map(async (meta) => {
      const adapter = adapterMap.get(meta.id);
      const res = await adapter.checkAuth();
      return [meta.id, { ...res, name: meta.name, loginUrl: meta.loginUrl }];
    })
  );
  const out = {};
  settled.forEach((item, idx) => {
    const meta = metas[idx];
    if (item.status === "fulfilled") {
      const [id, val] = item.value;
      out[id] = val;
    } else {
      out[meta.id] = {
        platform: meta.id,
        name: meta.name,
        loginUrl: meta.loginUrl,
        isAuthenticated: false,
        username: "",
        error: String(item.reason?.message || item.reason),
      };
    }
  });
  return out;
}

export async function listAllPlatformsOptions(targetPlatform = "all") {
  const requested = String(targetPlatform || "all").toLowerCase();
  if (requested !== "all") {
    const meta = getPlatform(requested);
    const id = meta ? meta.id : requested;
    const adapter = adapterMap.get(id);
    if (!adapter) {
      const err = new Error(`未注册的平台：${targetPlatform}`);
      err.code = "PLATFORM_NOT_FOUND";
      throw err;
    }
    return { [id]: await adapter.listOptions() };
  }

  const metas = listRegisteredPlatformMeta();
  const settled = await Promise.allSettled(
    metas.map(async (meta) => [meta.id, await adapterMap.get(meta.id).listOptions()])
  );
  const out = {};
  settled.forEach((item, idx) => {
    const meta = metas[idx];
    out[meta.id] =
      item.status === "fulfilled"
        ? item.value[1]
        : { error: String(item.reason?.message || item.reason) };
  });
  return out;
}
