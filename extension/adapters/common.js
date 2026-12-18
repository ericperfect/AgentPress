/**
 * Shared helpers for AgentPress platform adapters.
 */

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createError(code, message, hint = "") {
  const err = new Error(message);
  err.code = code;
  err.hint = hint;
  return err;
}

export async function getCookieValue(url, name) {
  try {
    const cookie = await chrome.cookies.get({ url, name });
    return cookie?.value || "";
  } catch {
    return "";
  }
}

export async function waitTabComplete(tabId, timeoutMs = 25000) {
  const existing = await chrome.tabs.get(tabId);
  if (existing.status === "complete") {
    return existing;
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      reject(createError("TAB_LOAD_TIMEOUT", `页面加载超时 (${timeoutMs}ms)`));
    }, timeoutMs);

    function listener(updatedId, info, tab) {
      if (updatedId === tabId && info.status === "complete") {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve(tab);
      }
    }
    chrome.tabs.onUpdated.addListener(listener);
  });
}

/**
 * Reuse an already-open tab matching `matchPattern`, or open a fresh tab to `openUrl`.
 * Returns `{ tab, created }`. Caller should close `tab.id` only if `created && closeAfter`.
 */
export async function findOrOpenTab(matchPattern, openUrl, { active = false, forceNew = false } = {}) {
  if (!forceNew && matchPattern) {
    const tabs = await chrome.tabs.query({ url: matchPattern });
    if (tabs.length > 0) {
      const target = tabs[0];
      if (active) {
        await chrome.tabs.update(target.id, { active: true });
      }
      await waitTabComplete(target.id);
      return { tab: target, created: false };
    }
  }
  const tab = await chrome.tabs.create({ url: openUrl, active });
  await waitTabComplete(tab.id);
  await sleep(600);
  return { tab, created: true };
}

/**
 * Execute an async function inside a real browser tab's MAIN world so same-origin
 * fetch() calls carry 100% genuine Origin, Referer, Cookie, and CSRF headers.
 */
export async function runInMainWorld(tabId, func, args = []) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    world: "MAIN",
    func,
    args,
  });
  if (!results || !results.length) {
    throw createError("SCRIPT_EXEC_FAILED", "页面上下文脚本未返回结果");
  }
  const value = results[0].result;
  if (value && value.__agentpressError) {
    throw createError(
      value.code || "PAGE_EXEC_ERROR",
      value.message || "页面操作失败",
      value.hint || ""
    );
  }
  return value;
}

export async function closeTabQuietly(tabId) {
  try {
    await chrome.tabs.remove(tabId);
  } catch {
    // ignore if user already closed it
  }
}
