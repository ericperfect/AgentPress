/**
 * AgentPress Studio Controller
 *
 * Powers the 1:1 WYSIWYG Review, One-Source Multi-Platform Entry & Multi-Style Workbench:
 * - Step 0: Single source Markdown entry -> 0.1s rule-based multi-platform split OR copy
 *   self-contained AI adaptation prompt (with full AgentPress tool usage + JSON schema) ->
 *   1-click JSON import, plus local Harness MCP quick guide.
 * - Side-by-side 3-theme preview (cyber-dark / apple-light / warm-editorial)
 * - Live editable previews for built-in platforms (WeChat 390px, Zhihu 690px, Xiaohongshu 3:4 cards)
 *   with extensible platform registry (`core/platforms.js`)
 * - Real-time compliance & local privacy blocklist gate
 * - Browser-native Canvas 2D PNG export (0 Python / 0 Playwright)
 * - Draft-only multi-platform dispatch via background Service Worker
 */

import { THEME_LIST, resolveTheme } from "../core/themes.js";
import { listPlatforms, normalizeTargetPlatforms } from "../core/platforms.js";
import { checkBundle, countReadableWords } from "../core/compliance.js";
import { compileWechatInlineHtml, compileZhihuHtml } from "../core/markdown.js";
import { canvasToBase64Png, renderCoverCanvas, renderXhsCardCanvas } from "../core/renderer.js";
import {
  buildAdaptationPrompt,
  buildHarnessPrompt,
  parseImportedBundle,
  splitSourceByRules,
} from "../core/splitter.js";

const DEFAULT_BRAND = {
  brand_name: "AgentPress",
  kicker_default: "AGENTPRESS · AI WORKFLOW",
  tagline: "一份源稿，一页 1:1 终审并安全填入多平台草稿箱。",
  short_sub: "AI 技术 · 独立造物 · 多平台工作流",
  avatar_data_uri: "../icons/icon-128.png",
};

const DEMO_SOURCE_MD = `# 用 AgentPress 搭建 1:1 终审的多平台技术创作流（GPL-3.0 开源）

写完一篇技术文章后，真正让人放弃更新的往往不是写作本身，而是接下来 1 小时的机械劳动：给不同平台反复改排版、切封面和 3:4 竖图、肉眼排查限流禁词，以及推完草稿后不得不在各个后台来回返工。

[AgentPress](https://github.com/ericperfect/AgentPress) 把整套「一份源稿 → 多平台差异化适配 → 1:1 终审与三风格对比 → 红线质检 → 全选项填入草稿箱」装进了一个纯本地浏览器插件里，且底层采用可扩展的平台注册架构。

## 核心工作流对比

| 阶段 | 传统手工 / 通用同步工具 | AgentPress 终审台 |
| :--- | :--- | :--- |
| **一源多端** | 手动复制粘贴按平台改多遍 | 1 份源稿按规则拆分，或由 AI / Harness 按标准 JSON 一次生成 |
| **风格挑选** | 改一次 CSS 重新导图 | 一页同屏并排对比 3 套精选主题，点击即全局切换 |
| **成片预览** | 推草稿后再切多个后台检查 | 本地 1:1 仿真框改字实时联动，确认无误再推草稿 |
| **安全边界** | 爬虫脚本易触发滑块或误发 | 100% 本地回环 + 物理只存草稿，Cookie 永不离开本机 |

## 两种使用方式

- **独立零环境模式**：在 Chrome 加载 AgentPress 扩展，贴入 1 份源稿即可按本地规则生成多端草稿，或复制提示词交给任意网页 AI 改写后导入预览。
- **本地 Harness / MCP 模式**：运行 7MB 单文件 Go 桥接程序，让 Codex、Gemini CLI、WorkBuddy、Antigravity、Cursor 或 Claude Code 通过标准 Streamable HTTP MCP 直连，写完直接推入本页 1:1 预览。
- **多平台可扩展架构**：当前内置微信公众号、知乎专栏与小红书图文，新增平台只需注册适配器与平台元信息，无需重写核心预览与质检逻辑。

## 三步启动本地 MCP 桥（可选）

\`\`\`bash
# 1. 启动 7MB 单文件本地桥（零 Python / 零 Node，仅监听 127.0.0.1:9533）
./dist/agentpress-bridge.exe serve

# 2. 在浏览器 AgentPress 弹窗复制 MCP JSON 配置并粘贴到你的 AI 客户端
# 3. AI 调用 press_open_studio 将成稿推入 1:1 终审台，确认后仅填入草稿箱
\`\`\`
`;

const DEMO_DRAFT = {
  sourceMarkdown: DEMO_SOURCE_MD,
  targetPlatforms: ["weixin", "zhihu", "xiaohongshu"],
  themeId: "cyber-dark",
  cover: {
    badge: "OPEN SOURCE · AGENTPRESS",
    title: "一份源稿，一页 <hl>1:1 终审</hl><br>多端草稿自动填满",
    subtitle: "三风格同屏挑选 · 浏览器原生出图 · 合规质检 · 零 Python 依赖",
    footer_tag: "开源多平台创作工作台",
  },
  wechat: {
    title: "用 AgentPress 搭建 1:1 终审的多平台技术创作流（GPL-3.0 开源）",
    author: "AgentPress",
    digest: "在一个页面里完成一源多端适配、同屏挑选 3 套风格、1:1 终审并一键填进各平台草稿箱。",
    collection: "AI 实战",
    original: true,
    openComment: true,
    sourceUrl: "",
    markdown: `写完一篇技术文章后，真正让人放弃更新的往往不是写作本身，而是接下来 1 小时的排版、切图、查禁词，以及推完草稿后不得不在各个后台来回返工。

**AgentPress** 把整套「一份源稿 → 多平台适配 → 1:1 预览微调 → 红线质检 → 全选项填入草稿箱」装进了一个纯本地浏览器插件里。

## 核心工作流对比

| 阶段 | 传统手工流程 | **AgentPress 终审台** |
| :--- | :--- | :--- |
| **一源多端** | 手动复制粘贴改多遍 | 本地规则拆分，或由 AI / Harness 按标准 JSON 导入 |
| **风格挑选** | 改一次 CSS 重新导图 | 一页同屏并排对比 3 套精选主题 |
| **成片预览** | 推草稿后再切各后台检查 | **本地 1:1 仿真框改字实时联动** |
| **合规防封** | 肉眼查禁词与隐私词 | 实时红灯硬拦截，本地词表永不上传 |
| **推送草稿** | 手动补封面、摘要、合集、话题 | 一键全选项填满，后台直接点发布 |

## 三步用起来

\`\`\`bash
# 1. Chrome 加载 AgentPress 扩展，零依赖打开 1:1 多平台创作预览台
# 2. 贴入 1 份源稿拆分或导入 AI JSON，在本地挑定风格并一键填入草稿箱
# 3. 如需接入 Codex / Gemini / WorkBuddy / Antigravity / Cursor，运行 7MB 单文件 Go 桥即可
\`\`\`

---

**参考地址（纯文本，可复制浏览器打开）**

- AgentPress 开源仓库：\`https://github.com/ericperfect/AgentPress\`

> 本文由 **AgentPress Studio** 1:1 实时排版生成，后台回复 **\`AgentPress\`** 可直接获取开源仓库地址。`,
  },
  zhihu: {
    title: "我是如何用纯本地浏览器扩展搭建 1:1 预览的多平台技术创作流的？（开源 AgentPress）",
    column: "",
    disclaimer: "",
    topics: ["人工智能", "效率工具", "开源项目"],
    markdown: `对于兼职写技术内容的开发者来说，多平台分发的真正痛点不只是「写完还要排版」，而是**推到草稿箱之后还得去多个后台逐字检查、发现一处错字又得回本地重推**。

[AgentPress](https://github.com/ericperfect/AgentPress)（GPL-3.0 开源）将「一源多端」入口、1:1 仿真预览、三风格对比出图、隐私合规拦截与可扩展的草稿全选项填充合为一体：

| 维度 | 传统手工 / 通用同步插件 | AgentPress |
| :--- | :--- | :--- |
| **本地依赖** | 往往需要 Python / Node / Playwright | **浏览器原生渲染，零环境装插件即用** |
| **安全边界** | 爬虫脚本易触发滑块或误发 | **100% 本地回环 + 物理只存草稿箱** |
| **扩展能力** | 硬编码固定平台逻辑 | **模块化平台注册表，当前内置公众号/知乎/小红书并可扩展更多平台** |
| **选项深度** | 通常只传标题和正文 | **补齐微信摘要/合集、知乎封面/3 话题、小红书原生多图与内容设置** |

---

> 项目已按 GPL-3.0 开源：[https://github.com/ericperfect/AgentPress](https://github.com/ericperfect/AgentPress)，欢迎 Star 或提 Issue 交流。`,
  },
  xhs: {
    title: "我把多端发文做成了1:1预览插件",
    body: `写完技术文章最怕的，不是排版累，而是推完草稿后去各个后台逐个检查、发现一个小错又得全部重来。

干脆做了个纯本地浏览器插件 AgentPress（GPL-3.0 开源）：

1. 只需维护 1 份源稿，支持本地规则拆分，也能复制提示词让 AI 改写后导入
2. 一页同屏对比 3 套高级视觉风格（赛博暗黑 / 苹果白 / 暖调杂志风），一眼挑定
3. 本地 1:1 仿真预览各平台成片效果，发现错字直接改、实时重绘 3:4 高清卡片
4. 实时拦截禁词和私有隐私词表，一键填满草稿箱与内容设置，最后由自己亲手点发

你平时多平台发文最头疼哪一步？评论区聊聊 👇`,
    tags: ["AI工具", "效率工具", "独立开发", "开源项目", "程序员", "自媒体干货"],
    collection: "",
    original: true,
    contentDeclaration: "",
    location: "",
    activity: "",
    allowCopy: true,
    mode: "fill_only",
    cards: [
      {
        type: "cover",
        eyebrow: "OPEN SOURCE · AGENTPRESS",
        title: "一页 <hl>1:1 终审</hl><br>多端草稿自动填满",
        subtitle: "一份源稿多平台适配、同屏挑选 3 套视觉风格与发前红线质检，零环境装插件即用",
        pills: ["一源多端", "零 Python 依赖", "物理只存草稿"],
        metrics: [
          { value: "1 份", label: "唯一源稿入口" },
          { value: "3 套", label: "内置高级主题" },
          { value: "100%", label: "纯本地零上传" },
        ],
      },
      {
        type: "compare",
        title: "为什么改用<hl>本地终审台</hl>？",
        lead: "把「推完再返工」变成「本地看定、推完直接发」",
        old_label: "传统多平台流程",
        old_items: [
          "推到草稿箱后还得切多个后台逐字重看，发现错字反复重推",
          "通用同步插件缺封面、缺话题、缺合集与原创设置，还要手点半天",
          "装重型爬虫框架既麻烦又容易踩平台风控红线",
        ],
        new_label: "AgentPress 新体验",
        new_items: [
          "本地一页 1:1 仿真手机/桌面成片效果，改字实时重绘",
          "同屏对比 3 套精选风格，浏览器原生导出高清封面与 3:4 卡片",
          "实时红线与隐私拦截，全选项填进草稿箱后直接点发布",
        ],
      },
      {
        type: "bullets",
        title: "核心亮点：<hl>专为创作者减负</hl>",
        lead: "内置核心创作阵地，架构预留多平台扩展能力",
        items: [
          { num: "01", title: "一份源稿多端适配", desc: "支持本地规则拆分，也支持复制规范提示词让 AI 精改并导入预览" },
          { num: "02", title: "三风格同屏速选", desc: "赛博暗黑、极简苹果白、暖调杂志风并排预览，一键全局换肤" },
          { num: "03", title: "可选直连 AI 客户端", desc: "配 7MB 单文件本地桥，任意 Harness / AI 工具通过标准 MCP 协议推送终审" },
        ],
        callout: "所有数据 100% 留在你的浏览器，物理不含自动点发布按钮，安心可控。",
      },
      {
        type: "ending",
        title: "把时间留给<hl>真正值得写的思考</hl>",
        summary: [
          "零 Python / 零 Node 门槛，装完浏览器扩展打开就能用",
          "采用 GPL-3.0 开源，创作者产出文章与图片 100% 归本人所有",
          "项目名 AgentPress，欢迎一起扩展更多平台与卡片版式",
        ],
        question: "你平时多平台发文最头疼哪一步？欢迎评论区聊聊",
      },
    ],
  },
  platforms: {},
};

let brand = { ...DEFAULT_BRAND };
let privacyBlocklistRaw = "";
let draft = structuredClone(DEMO_DRAFT);
let inboxDrafts = [];
let activeDraftId = "";
let inboxFilter = "all";
let currentTab = "source";
let activeCardIdx = 0;
let lastCompliance = null;

// Lazy per-tab canvas state (fast WebP preview; lossless PNG Base64 encoded only on download/sync)
const dirtyTabs = { compare: true, wechat: true, zhihu: true, xhs: true };
let wechatCoverCanvas = null;
let zhihuCoverCanvas = null;
let xhsCardCanvases = [];
let xhsPreviewUrls = [];

function normalizeImageAsset(item, fallbackName = "image.png") {
  if (!item) return null;
  if (typeof item === "string") {
    const trimmed = item.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith("data:")) {
      const m = trimmed.match(/^data:([^;]+);base64,(.+)$/i);
      return {
        name: fallbackName,
        mimeType: m ? m[1] : "image/png",
        base64: m ? m[2] : "",
        dataUrl: trimmed,
      };
    }
    return { name: fallbackName, mimeType: "image/png", base64: "", dataUrl: trimmed };
  }
  if (typeof item === "object") {
    const mimeType = item.mimeType || "image/png";
    let base64 = item.base64 || "";
    let dataUrl = item.dataUrl || "";
    if (!dataUrl && base64) dataUrl = `data:${mimeType};base64,${base64}`;
    if (!base64 && dataUrl.startsWith("data:")) {
      const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/i);
      if (m) base64 = m[2];
    }
    if (!dataUrl) return null;
    return { name: item.name || fallbackName, mimeType, base64, dataUrl };
  }
  return null;
}

function getCustomWechatCoverRaw() {
  return normalizeImageAsset(draft.cover?.wechatImage, "cover-wechat.png");
}

function getCustomWechatCover() {
  if (draft.cover?.useWechatCustomImage === false) return null;
  return getCustomWechatCoverRaw();
}

function getCustomZhihuCoverRaw() {
  return normalizeImageAsset(draft.cover?.zhihuImage, "cover-zhihu.png");
}

function getCustomZhihuCover() {
  if (draft.cover?.useZhihuCustomImage === false) return null;
  return getCustomZhihuCoverRaw();
}

function getCustomXhsImagesRaw() {
  const arr = Array.isArray(draft.xhs?.customImages) ? draft.xhs.customImages : [];
  return arr
    .map((item, idx) => normalizeImageAsset(item, `custom-${String(idx + 1).padStart(2, "0")}.png`))
    .filter(Boolean);
}

function getCustomXhsImages() {
  if (draft.xhs?.useCustomImages === false) return [];
  return getCustomXhsImagesRaw();
}

function buildPreviewImageMap(assetsObj) {
  const map = {};
  if (!assetsObj || typeof assetsObj !== "object") return map;
  for (const [rawKey, rawVal] of Object.entries(assetsObj)) {
    const key = String(rawKey || "").trim();
    if (!key) continue;
    const baseName = key.split(/[\\/]/).pop() || "image.png";
    const norm = normalizeImageAsset(rawVal, baseName);
    if (!norm?.dataUrl) continue;
    map[key] = norm.dataUrl;
    const noDot = key.replace(/^\.\//, "");
    map[noDot] = norm.dataUrl;
    map[`./${noDot}`] = norm.dataUrl;
  }
  return map;
}

function resolveHtmlAssetPlaceholders(html, imageMap) {
  let out = String(html || "");
  if (!out || !imageMap) return out;
  for (const [placeholder, dataUrl] of Object.entries(imageMap)) {
    if (!placeholder || !dataUrl) continue;
    out = out
      .split(`src="${placeholder}"`).join(`src="${dataUrl}"`)
      .split(`src='${placeholder}'`).join(`src='${dataUrl}'`);
  }
  return out;
}

function collectBodyImagesForHtml(html, assetsObj) {
  const result = [];
  if (!html || !assetsObj || typeof assetsObj !== "object") return result;
  const seen = new Set();
  for (const [rawKey, rawVal] of Object.entries(assetsObj)) {
    const key = String(rawKey || "").trim();
    if (!key) continue;
    const noDot = key.replace(/^\.\//, "");
    let matchedPlaceholder = "";
    if (html.includes(key)) matchedPlaceholder = key;
    else if (html.includes(noDot)) matchedPlaceholder = noDot;
    else if (html.includes(`./${noDot}`)) matchedPlaceholder = `./${noDot}`;
    if (!matchedPlaceholder || seen.has(matchedPlaceholder)) continue;
    const baseName = noDot.split(/[\\/]/).pop() || "image.png";
    const norm = normalizeImageAsset(rawVal, baseName);
    if (!norm?.base64) continue;
    seen.add(matchedPlaceholder);
    result.push({
      name: norm.name || baseName,
      mimeType: norm.mimeType || "image/png",
      base64: norm.base64,
      placeholder: matchedPlaceholder,
    });
  }
  return result;
}

function isUsingCustomWechatHtml() {
  return Boolean(
    draft.wechat?.content_html &&
      draft.wechat.content_html.trim() &&
      draft.wechat.useCustomHtml !== false
  );
}

function updatePassthroughIndicators() {
  const hasHtml = Boolean(draft.wechat?.content_html && draft.wechat.content_html.trim());
  const usingHtml = isUsingCustomWechatHtml();
  document.getElementById("wc-custom-html-bar")?.classList.toggle("hidden", !hasHtml);
  document.getElementById("btn-wc-mode-html")?.classList.toggle("active", usingHtml);
  document.getElementById("btn-wc-mode-md")?.classList.toggle("active", !usingHtml);

  const hasWcCover = Boolean(getCustomWechatCoverRaw());
  const usingWcCover = Boolean(getCustomWechatCover());
  document.getElementById("wc-custom-cover-bar")?.classList.toggle("hidden", !hasWcCover);
  document.getElementById("btn-wc-cover-custom")?.classList.toggle("active", usingWcCover);
  document.getElementById("btn-wc-cover-tpl")?.classList.toggle("active", !usingWcCover);

  const hasZhCover = Boolean(getCustomZhihuCoverRaw());
  const usingZhCover = Boolean(getCustomZhihuCover());
  document.getElementById("zh-custom-cover-bar")?.classList.toggle("hidden", !hasZhCover);
  document.getElementById("btn-zh-cover-custom")?.classList.toggle("active", usingZhCover);
  document.getElementById("btn-zh-cover-tpl")?.classList.toggle("active", !usingZhCover);

  const customXhsRaw = getCustomXhsImagesRaw();
  const usingXhsCustom = getCustomXhsImages().length > 0;
  const xhsBar = document.getElementById("xhs-custom-imgs-bar");
  if (xhsBar) {
    xhsBar.classList.toggle("hidden", customXhsRaw.length === 0);
    const customBtn = document.getElementById("btn-xhs-imgs-custom");
    if (customBtn && customXhsRaw.length) {
      customBtn.textContent = `AI 自定义原图 (${customXhsRaw.length}张)`;
    }
    customBtn?.classList.toggle("active", usingXhsCustom);
    document.getElementById("btn-xhs-imgs-tpl")?.classList.toggle("active", !usingXhsCustom);
  }
}

function canvasToPreviewUrl(canvas) {
  try {
    const webp = canvas.toDataURL("image/webp", 0.9);
    if (webp && webp.startsWith("data:image/webp")) return webp;
  } catch {
    // fallback to png
  }
  return canvas.toDataURL("image/png");
}

function markTabsDirty(tabs) {
  for (const t of tabs) {
    if (t in dirtyTabs) dirtyTabs[t] = true;
  }
}

function setButtonDirty(btnId, dirty, cleanText) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  btn.classList.toggle("btn-dirty", dirty);
  btn.textContent = dirty ? `${cleanText} *` : cleanText;
}

function rpc(method, params = {}) {
  return new Promise((resolve) => {
    if (!chrome?.runtime?.sendMessage) {
      resolve({ ok: false, error: "当前不在 Chrome 扩展环境运行" });
      return;
    }
    chrome.runtime.sendMessage({ type: "studio:rpc", method, params }, (resp) =>
      resolve(resp || { ok: false, error: "无响应" })
    );
  });
}

function getPrivacyList() {
  return String(privacyBlocklistRaw || "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith("#"));
}

let wechatZoomMode = "auto";

function updateWechatPhoneScale() {
  const panel = document.getElementById("panel-wechat");
  const stage = panel?.querySelector(".phone-stage");
  const phone = document.getElementById("wc-phone");
  if (!panel || !stage || !phone || !panel.classList.contains("active")) return;

  const stageW = stage.clientWidth;
  const stageH = stage.clientHeight;
  if (stageW < 100 || stageH < 100) return;

  const availW = Math.max(320, stageW - 28);
  const availH = Math.max(440, stageH - 16);
  let scale = 1;

  if (wechatZoomMode === "auto") {
    const byW = Math.min(1.28, availW / 394);
    const byH = Math.min(1.28, availH / 760);
    if (availW < 406) {
      scale = Math.max(0.75, byW);
    } else {
      scale = Math.max(1.0, Math.min(byW, byH));
    }
  } else {
    scale = Number(wechatZoomMode) || 1;
  }

  const logicalH = Math.max(500, Math.min(840, Math.floor(availH / scale)));
  phone.style.zoom = scale.toFixed(3);
  phone.style.height = `${logicalH}px`;
  stage.style.alignItems = logicalH * scale > availH + 4 ? "flex-start" : "center";
}

function switchTab(tabId, triggerRender = true) {
  const targetBtn = document.querySelector(`.tab[data-tab="${tabId}"]`);
  if (!targetBtn) return;
  currentTab = tabId;
  document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b === targetBtn));
  document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.id === `panel-${tabId}`));
  if (tabId === "wechat") {
    requestAnimationFrame(updateWechatPhoneScale);
  }
  if (triggerRender) renderTabIfNeeded(tabId);
}

let toastTimer = null;

function showToast(message, isError = false) {
  const el = document.getElementById("studio-toast");
  if (!el) return;
  el.textContent = message;
  el.className = `studio-toast${isError ? " err" : ""}`;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 3600);
}

function showBanner(elId, ok, htmlContent) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.className = `status-banner ${ok ? "ok" : "err"}`;
  el.innerHTML = htmlContent;
  el.classList.remove("hidden");
}

async function copyText(text, btn, okLabel = "✓ 已复制") {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  if (btn) {
    const prev = btn.textContent;
    btn.textContent = okLabel;
    setTimeout(() => (btn.textContent = prev), 1600);
  }
}

function deriveDraftTitle(d) {
  return (
    d?.wechat?.title ||
    d?.zhihu?.title ||
    d?.xhs?.title ||
    String(d?.cover?.title || "").replace(/<[^>]+>/g, " ").trim() ||
    "未命名稿件"
  ).slice(0, 48);
}

function createEmptyDraftShell() {
  return {
    sourceMarkdown: "",
    targetPlatforms: listPlatforms().map((p) => p.id),
    themeId: "cyber-dark",
    customTheme: null,
    cover: {
      badge: brand.kicker_default || "AGENTPRESS",
      title: "",
      subtitle: "",
      footer_tag: brand.short_sub || "",
      wechatImage: null,
      zhihuImage: null,
    },
    wechat: {
      title: "",
      author: brand.brand_name || "AgentPress",
      digest: "",
      collection: "",
      original: true,
      canReward: false,
      platformRecommend: true,
      openComment: true,
      onlyFansComment: false,
      claimSourceType: "",
      sourceUrl: "",
      markdown: "",
      content_html: "",
    },
    zhihu: {
      title: "",
      column: "",
      disclaimer: "",
      commentPermission: "anyone",
      questionUrl: "",
      scheduleTime: "",
      topics: [],
      markdown: "",
    },
    xhs: {
      title: "",
      body: "",
      tags: [],
      collection: "",
      original: false,
      contentDeclaration: "",
      location: "",
      activity: "",
      allowCopy: true,
      scheduleTime: "",
      mode: "draft",
      cards: [],
      customImages: [],
    },
    assets: {},
    platforms: {},
  };
}

function normalizeFullDraft(raw) {
  if (!raw || typeof raw !== "object") return structuredClone(DEMO_DRAFT);
  const base = createEmptyDraftShell();
  return {
    ...base,
    ...raw,
    sourceMarkdown:
      typeof raw.sourceMarkdown === "string"
        ? raw.sourceMarkdown
        : typeof raw.source_markdown === "string"
          ? raw.source_markdown
          : "",
    targetPlatforms: normalizeTargetPlatforms(raw.targetPlatforms || raw.target_platforms),
    customTheme: raw.customTheme || raw.custom_theme || null,
    cover: { ...base.cover, ...(raw.cover || {}) },
    wechat: { ...base.wechat, ...(raw.wechat || {}) },
    zhihu: { ...base.zhihu, ...(raw.zhihu || {}) },
    xhs: { ...base.xhs, ...(raw.xhs || {}) },
    assets: raw.assets && typeof raw.assets === "object" && !Array.isArray(raw.assets) ? { ...raw.assets } : {},
    platforms: { ...(raw.platforms || {}) },
  };
}

function formatShortTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

async function persistInbox() {
  if (chrome?.storage?.local) {
    await chrome.storage.local.set({
      studioDrafts: inboxDrafts.slice(0, 30),
      activeDraftId,
    });
  }
}

async function persistDraft() {
  const now = new Date().toISOString();
  const idx = inboxDrafts.findIndex((r) => r.id === activeDraftId);
  if (idx >= 0) {
    inboxDrafts[idx] = {
      ...inboxDrafts[idx],
      title: deriveDraftTitle(draft),
      updatedAt: now,
      data: draft,
    };
  } else {
    const id = `draft_${Date.now()}`;
    activeDraftId = id;
    inboxDrafts.unshift({
      id,
      title: deriveDraftTitle(draft),
      origin: "manual",
      originLabel: "✏️ 手动新建",
      createdAt: now,
      updatedAt: now,
      unread: false,
      syncStatus: {},
      data: draft,
    });
  }
  updateInboxBadge();
  await persistInbox();
}

async function createInboxRecord(draftData, origin, originLabel) {
  const now = new Date().toISOString();
  const id = `draft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const rec = {
    id,
    title: deriveDraftTitle(draftData),
    origin,
    originLabel,
    createdAt: now,
    updatedAt: now,
    unread: false,
    syncStatus: {},
    data: draftData,
  };
  inboxDrafts = [rec, ...inboxDrafts].slice(0, 30);
  activeDraftId = id;
  draft = draftData;
  updateInboxBadge();
  await persistInbox();
  renderInboxList();
  return rec;
}

function updateInboxBadge() {
  const countEl = document.getElementById("inbox-count");
  const dotEl = document.getElementById("inbox-unread-dot");
  if (countEl) countEl.textContent = String(inboxDrafts.length);
  if (dotEl) {
    const hasUnread = inboxDrafts.some((d) => d.unread);
    dotEl.classList.toggle("hidden", !hasUnread);
  }
}

function renderInboxList() {
  const container = document.getElementById("inbox-list");
  if (!container) return;

  const filtered = inboxDrafts.filter((rec) => {
    const statuses = Object.values(rec.syncStatus || {});
    const anySynced = statuses.some((s) => s.status === "synced");
    if (inboxFilter === "mcp") return rec.origin === "mcp";
    if (inboxFilter === "synced") return anySynced;
    if (inboxFilter === "pending") return !anySynced;
    return true;
  });

  if (!filtered.length) {
    container.innerHTML = '<div class="inbox-empty">暂无匹配的稿件记录</div>';
    return;
  }

  const allPlats = listPlatforms();
  container.innerHTML = filtered
    .map((rec) => {
      const targets = normalizeTargetPlatforms(rec.data?.targetPlatforms);
      const isAct = rec.id === activeDraftId;
      const pillsHtml = targets
        .map((pid) => {
          const meta = allPlats.find((p) => p.id === pid);
          const name = meta ? `${meta.icon} ${meta.shortName}` : pid;
          const st = rec.syncStatus?.[pid];
          if (st?.status === "synced") {
            const label = `${name} ✓ 已推`;
            return st.url
              ? `<a class="sync-pill synced" href="${st.url}" target="_blank" title="已推草稿，点击直达">${label}</a>`
              : `<span class="sync-pill synced">${label}</span>`;
          }
          if (st?.status === "failed") {
            return `<span class="sync-pill failed" title="${st.error || ""}">${name} ✗ 失败</span>`;
          }
          return `<span class="sync-pill">${name} 待推</span>`;
        })
        .join("");

      return `
        <div class="inbox-card ${isAct ? "active" : ""}" data-rec-id="${rec.id}">
          <div class="inbox-card-top">
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="origin-pill ${rec.origin || ""}">${rec.originLabel || "本地稿件"}</span>
              ${rec.unread ? '<span class="unread-dot" title="新收到"></span>' : ""}
              ${isAct ? '<span style="color:#22d3ee;font-weight:700;">当前</span>' : ""}
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="inbox-time">${formatShortTime(rec.updatedAt || rec.createdAt)}</span>
              <button class="inbox-del" data-del-id="${rec.id}" title="删除此记录">删除</button>
            </div>
          </div>
          <div class="inbox-title">${rec.title || "未命名稿件"}</div>
          <div class="inbox-statuses">${pillsHtml}</div>
        </div>
      `;
    })
    .join("");

  container.querySelectorAll("a.sync-pill").forEach((link) => {
    link.addEventListener("click", (e) => e.stopPropagation());
  });

  container.querySelectorAll(".inbox-card").forEach((cardEl) => {
    cardEl.addEventListener("click", async () => {
      const id = cardEl.dataset.recId;
      const rec = inboxDrafts.find((r) => r.id === id);
      if (!rec) return;
      rec.unread = false;
      activeDraftId = rec.id;
      draft = normalizeFullDraft(rec.data);
      activeCardIdx = 0;
      await persistInbox();
      updateInboxBadge();
      populateInputsFromDraft();
      await renderAll();
      renderInboxList();
      document.getElementById("drawer-inbox").classList.add("hidden");
      showToast(`已切换至：${rec.title}`);
    });
  });

  container.querySelectorAll(".inbox-del").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const id = btn.dataset.delId;
      inboxDrafts = inboxDrafts.filter((r) => r.id !== id);
      if (activeDraftId === id) {
        if (inboxDrafts.length) {
          activeDraftId = inboxDrafts[0].id;
          draft = normalizeFullDraft(inboxDrafts[0].data);
        } else {
          const fresh = structuredClone(DEMO_DRAFT);
          await createInboxRecord(fresh, "demo", "✨ 内置示例");
          populateInputsFromDraft();
          await renderAll();
          return;
        }
        populateInputsFromDraft();
        await renderAll();
      }
      await persistInbox();
      updateInboxBadge();
      renderInboxList();
    });
  });
}

async function loadState() {
  if (chrome?.storage?.local) {
    const stored = await chrome.storage.local.get([
      "brandConfig",
      "privacyBlocklist",
      "studioDraft",
      "studioDrafts",
      "activeDraftId",
      "cachedPlatformOptions",
    ]);
    if (stored.brandConfig) brand = { ...DEFAULT_BRAND, ...stored.brandConfig };
    if (typeof stored.privacyBlocklist === "string") privacyBlocklistRaw = stored.privacyBlocklist;
    if (stored.cachedPlatformOptions && typeof stored.cachedPlatformOptions === "object") {
      cachedPlatformOptions = stored.cachedPlatformOptions;
    }
    if (Array.isArray(stored.studioDrafts) && stored.studioDrafts.length) {
      inboxDrafts = stored.studioDrafts.map((r) =>
        r.originLabel === "✨ 本地草稿" || r.originLabel === "✨ 本地稿件"
          ? { ...r, origin: "demo", originLabel: "✨ 内置示例" }
          : r
      );
      activeDraftId = stored.activeDraftId || inboxDrafts[0].id;
      const activeRec = inboxDrafts.find((r) => r.id === activeDraftId) || inboxDrafts[0];
      activeDraftId = activeRec.id;
      draft = normalizeFullDraft(activeRec.data);
      if (draft.zhihu?.column === "技术笔记") {
        draft.zhihu.column = "";
      }
    }
  }
  if (!inboxDrafts.length) {
    const now = new Date().toISOString();
    activeDraftId = `draft_${Date.now()}`;
    inboxDrafts = [
      {
        id: activeDraftId,
        title: deriveDraftTitle(draft),
        origin: "demo",
        originLabel: "✨ 内置示例",
        createdAt: now,
        updatedAt: now,
        unread: false,
        syncStatus: {},
        data: draft,
      },
    ];
  }
  updateInboxBadge();
}

function renderPlatformSelectors() {
  const platforms = listPlatforms();
  const active = new Set(normalizeTargetPlatforms(draft.targetPlatforms));

  // Source tab target platform checkboxes
  const srcContainer = document.getElementById("source-platform-checks");
  srcContainer.innerHTML = platforms
    .map(
      (p) => `
      <label class="chk">
        <input type="checkbox" class="src-plat-chk" data-plat-id="${p.id}" ${active.has(p.id) ? "checked" : ""} />
        ${p.icon} ${p.name}
      </label>`
    )
    .join("");

  srcContainer.querySelectorAll(".src-plat-chk").forEach((chk) => {
    chk.addEventListener("change", () => {
      const selected = Array.from(document.querySelectorAll(".src-plat-chk:checked")).map(
        (c) => c.dataset.platId
      );
      draft.targetPlatforms = selected.length ? selected : [chk.dataset.platId];
      if (!selected.length) chk.checked = true;
      persistDraft();
      updateComplianceUI();
      renderSyncPlatformChecks();
    });
  });

  renderSyncPlatformChecks();
}

function renderSyncPlatformChecks() {
  const platforms = listPlatforms();
  const active = new Set(normalizeTargetPlatforms(draft.targetPlatforms));
  const syncBox = document.getElementById("sync-checks");
  syncBox.innerHTML = platforms
    .map(
      (p) => `
      <label class="chk">
        <input type="checkbox" class="sync-plat-chk" data-plat-id="${p.id}" ${active.has(p.id) ? "checked" : ""} />
        ${p.icon} ${p.name}（${p.syncDescription}）
      </label>`
    )
    .join("");
}

function populateInputsFromDraft() {
  document.getElementById("src-md").value = draft.sourceMarkdown || "";
  document.getElementById("src-word-count").textContent = `${countReadableWords(draft.sourceMarkdown || "")} 字`;
  renderPlatformSelectors();

  document.getElementById("quick-cover-badge").value = draft.cover?.badge || "";
  document.getElementById("quick-cover-title").value = draft.cover?.title || "";
  document.getElementById("quick-cover-sub").value = draft.cover?.subtitle || "";

  document.getElementById("wc-title").value = draft.wechat.title || "";
  document.getElementById("wc-author").value = draft.wechat.author || brand.brand_name;
  document.getElementById("wc-digest").value = draft.wechat.digest || "";
  document.getElementById("wc-collection").value = draft.wechat.collection || "";
  document.getElementById("wc-source-url").value = draft.wechat.sourceUrl || "";
  document.getElementById("wc-original").checked = draft.wechat.original !== false;
  const rewardEl = document.getElementById("wc-reward");
  rewardEl.disabled = !document.getElementById("wc-original").checked;
  rewardEl.checked = document.getElementById("wc-original").checked && Boolean(draft.wechat.canReward);
  document.getElementById("wc-recommend").checked = draft.wechat.platformRecommend !== false;
  document.getElementById("wc-comment-mode").value =
    draft.wechat.openComment === false ? "off" : draft.wechat.onlyFansComment ? "fans" : "all";
  document.getElementById("wc-claim-source").value = draft.wechat.claimSourceType || "";
  document.getElementById("wc-md").value = draft.wechat.markdown || "";

  document.getElementById("zh-title").value = draft.zhihu.title || "";
  document.getElementById("zh-column").value = draft.zhihu.column || "";
  document.getElementById("zh-disclaimer").value =
    draft.zhihu.disclaimer === "ai_generated" ? "ai_creation" : draft.zhihu.disclaimer || "";
  document.getElementById("zh-comment-perm").value = draft.zhihu.commentPermission || "anyone";
  document.getElementById("zh-question").value = draft.zhihu.questionUrl || "";
  document.getElementById("zh-schedule").value = draft.zhihu.scheduleTime || "";
  document.getElementById("zh-topics").value = (draft.zhihu.topics || []).join(", ");
  document.getElementById("zh-md").value = draft.zhihu.markdown || "";

  document.getElementById("xhs-title").value = draft.xhs.title || "";
  document.getElementById("xhs-body").value = draft.xhs.body || "";
  document.getElementById("xhs-tags").value = (draft.xhs.tags || []).join(", ");
  document.getElementById("xhs-collection").value = draft.xhs.collection || "";
  document.getElementById("xhs-declaration").value = draft.xhs.contentDeclaration || "";
  document.getElementById("xhs-activity").value = draft.xhs.activity || "";
  document.getElementById("xhs-location").value = draft.xhs.location || "";
  document.getElementById("xhs-schedule").value = draft.xhs.scheduleTime || "";
  document.getElementById("xhs-original").checked = Boolean(draft.xhs.original);
  document.getElementById("xhs-allow-copy").checked = draft.xhs.allowCopy !== false;
  document.getElementById("xhs-cards-json").value = JSON.stringify(draft.xhs.cards || [], null, 2);
}

function readDraftFromInputs() {
  draft.sourceMarkdown = document.getElementById("src-md").value;
  document.getElementById("src-word-count").textContent = `${countReadableWords(draft.sourceMarkdown)} 字`;

  draft.cover = {
    ...(draft.cover || {}),
    badge: document.getElementById("quick-cover-badge").value,
    title: document.getElementById("quick-cover-title").value,
    subtitle: document.getElementById("quick-cover-sub").value,
  };
  const wcCommentMode = document.getElementById("wc-comment-mode").value;
  draft.wechat = {
    ...draft.wechat,
    title: document.getElementById("wc-title").value,
    author: document.getElementById("wc-author").value,
    digest: document.getElementById("wc-digest").value,
    collection: document.getElementById("wc-collection").value,
    sourceUrl: document.getElementById("wc-source-url").value,
    original: document.getElementById("wc-original").checked,
    canReward: document.getElementById("wc-reward").checked,
    platformRecommend: document.getElementById("wc-recommend").checked,
    openComment: wcCommentMode !== "off",
    onlyFansComment: wcCommentMode === "fans",
    claimSourceType: document.getElementById("wc-claim-source").value,
    markdown: document.getElementById("wc-md").value,
  };
  draft.zhihu = {
    title: document.getElementById("zh-title").value,
    column: document.getElementById("zh-column").value,
    disclaimer: document.getElementById("zh-disclaimer").value,
    commentPermission: document.getElementById("zh-comment-perm").value,
    questionUrl: document.getElementById("zh-question").value,
    scheduleTime: document.getElementById("zh-schedule").value,
    topics: document
      .getElementById("zh-topics")
      .value.split(/[,，、\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3),
    markdown: document.getElementById("zh-md").value,
  };
  draft.xhs.title = document.getElementById("xhs-title").value;
  draft.xhs.body = document.getElementById("xhs-body").value;
  draft.xhs.tags = document
    .getElementById("xhs-tags")
    .value.split(/[,，、\s]+/)
    .map((s) => s.replace(/^#/, "").trim())
    .filter(Boolean);
  draft.xhs.collection = document.getElementById("xhs-collection").value;
  draft.xhs.contentDeclaration = document.getElementById("xhs-declaration").value;
  draft.xhs.activity = document.getElementById("xhs-activity").value;
  draft.xhs.location = document.getElementById("xhs-location").value;
  draft.xhs.scheduleTime = document.getElementById("xhs-schedule").value;
  draft.xhs.original = document.getElementById("xhs-original").checked;
  draft.xhs.allowCopy = document.getElementById("xhs-allow-copy").checked;
  draft.xhs.mode = "draft";

  try {
    const parsedCards = JSON.parse(document.getElementById("xhs-cards-json").value);
    if (Array.isArray(parsedCards)) draft.xhs.cards = parsedCards;
  } catch {
    // Keep last valid cards while user is mid-edit in JSON
  }
}

function updateComplianceUI() {
  lastCompliance = checkBundle({
    cover: draft.cover,
    wechatTitle: draft.wechat.title,
    wechatDigest: draft.wechat.digest,
    wechatMd: draft.wechat.markdown,
    wechatHtml: isUsingCustomWechatHtml() ? draft.wechat.content_html : "",
    zhihuTitle: draft.zhihu.title,
    zhihuMd: draft.zhihu.markdown,
    xhsTitle: draft.xhs.title,
    xhsBody: draft.xhs.body,
    xhsTags: draft.xhs.tags,
    cards: draft.xhs.cards,
    targetPlatforms: draft.targetPlatforms,
    extraPlatforms: draft.platforms,
    customBlocklist: getPrivacyList(),
  });

  const btn = document.getElementById("btn-compliance");
  if (lastCompliance.errorCount > 0) {
    btn.className = "badge fail";
    btn.textContent = `✗ ${lastCompliance.errorCount} 红线错误`;
  } else if (lastCompliance.warnCount > 0) {
    btn.className = "badge warn";
    btn.textContent = `⚠ ${lastCompliance.warnCount} 项提醒`;
  } else {
    btn.className = "badge pass";
    btn.textContent = "✓ 质检通过";
  }

  document.getElementById("wc-word-count").textContent = `${lastCompliance.stats.wechatWords} 字`;
  document.getElementById("wc-digest-count").textContent = `(${draft.wechat.digest.length}/120，建议 ≤54)`;
  document.getElementById("zh-word-count").textContent = `${lastCompliance.stats.zhihuWords} 字`;

  const xCounter = document.getElementById("xhs-title-counter");
  const len = lastCompliance.stats.xhsTitleLen;
  xCounter.textContent = `${len} / 20 字`;
  xCounter.className = len > 20 ? "stat-pill bad" : "stat-pill";
}

let compareRenderSeq = 0;
let wechatRenderSeq = 0;
let zhihuRenderSeq = 0;
let xhsRenderSeq = 0;

async function renderThreeStyleComparison() {
  const seq = ++compareRenderSeq;
  const grid = document.getElementById("compare-grid");
  const firstCard = (draft.xhs.cards && draft.xhs.cards[0]) || DEMO_DRAFT.xhs.cards[0];
  const cardTotal = Math.max(1, (draft.xhs.cards || []).length);
  const coverSnapshot = { ...(draft.cover || {}) };
  const selectedThemeId = draft.themeId;
  const customWcCover = getCustomWechatCover();
  const customXhsImgs = getCustomXhsImages();

  const themesToShow = [...THEME_LIST];
  if ((draft.customTheme && typeof draft.customTheme === "object") || customWcCover || customXhsImgs.length) {
    themesToShow.push(
      resolveTheme(
        "custom",
        draft.customTheme || { name: "自定义素材", subtitle: "AI / 创作者直通原图", badge: "CUSTOM" }
      )
    );
  }

  const renderedCols = await Promise.all(
    themesToShow.map(async (theme) => {
      const isCustomSlot = theme.id === "custom";
      let coverUrl = "";
      let cardUrl = "";

      if (isCustomSlot && customWcCover) {
        coverUrl = customWcCover.dataUrl;
      } else {
        const coverCanvas = await renderCoverCanvas({
          cover: coverSnapshot,
          ratio: "wechat",
          themeId: theme.id,
          customTheme: isCustomSlot ? draft.customTheme : null,
          brand,
          avatarSrc: brand.avatar_data_uri,
        });
        coverUrl = canvasToPreviewUrl(coverCanvas);
      }

      if (isCustomSlot && customXhsImgs.length) {
        cardUrl = customXhsImgs[0].dataUrl;
      } else {
        const cardCanvas = await renderXhsCardCanvas({
          card: firstCard,
          index: 1,
          total: cardTotal,
          themeId: theme.id,
          customTheme: isCustomSlot ? draft.customTheme : null,
          kicker: brand.kicker_default,
          brand,
          avatarSrc: brand.avatar_data_uri,
          imageMap: buildPreviewImageMap(draft.assets),
        });
        cardUrl = canvasToPreviewUrl(cardCanvas);
      }

      const isSelected = selectedThemeId === theme.id;
      const col = document.createElement("div");
      col.className = `style-card ${isSelected ? "selected" : ""}`;
      col.innerHTML = `
        <div class="style-head">
          <div>
            <div class="style-title">${theme.name} <small style="color:#22d3ee;font-weight:600;margin-left:4px;">${theme.badge}</small></div>
            <div class="style-sub">${theme.subtitle}</div>
          </div>
          <button class="${isSelected ? "btn-primary" : "btn-ghost"}" data-pick-theme="${theme.id}">
            ${isSelected ? "✓ 当前选用" : "选用此风格"}
          </button>
        </div>
        <img class="style-img-cover" src="${coverUrl}" alt="${theme.name} 封面" />
        <img class="style-img-card" src="${cardUrl}" alt="${theme.name} 首卡" />
      `;
      col.querySelector("[data-pick-theme]").addEventListener("click", async () => {
        draft.themeId = theme.id;
        await persistDraft();
        await renderAll();
      });
      return col;
    })
  );

  // Drop stale async render results so cards can never duplicate or flicker
  if (seq !== compareRenderSeq) return;
  dirtyTabs.compare = false;
  grid.replaceChildren(...renderedCols);
}

function renderWechatText() {
  updatePassthroughIndicators();
  document.getElementById("wc-share-title").textContent = draft.wechat.title || "未填标题";
  document.getElementById("wc-share-digest").textContent = draft.wechat.digest || "（未填摘要）";
  document.getElementById("wc-preview-h1").textContent = draft.wechat.title || "未填标题";
  document.getElementById("wc-preview-author").textContent = draft.wechat.author || brand.brand_name;
  document.getElementById("wc-preview-orig").style.display = draft.wechat.original ? "inline-block" : "none";
  document.getElementById("wc-preview-col").textContent = draft.wechat.collection
    ? `# 合集 · ${draft.wechat.collection}`
    : "";
  const bodyEl = document.getElementById("wc-preview-body");
  const imgMap = buildPreviewImageMap(draft.assets);
  if (isUsingCustomWechatHtml()) {
    bodyEl.innerHTML = resolveHtmlAssetPlaceholders(draft.wechat.content_html, imgMap);
  } else {
    bodyEl.innerHTML = compileWechatInlineHtml(draft.wechat.markdown, draft.themeId, draft.customTheme, imgMap);
  }
}

async function renderWechatPreview() {
  renderWechatText();
  const seq = ++wechatRenderSeq;
  const customCover = getCustomWechatCover();
  if (customCover) {
    wechatCoverCanvas = null;
    dirtyTabs.wechat = false;
    document.getElementById("wc-cover-preview").src = customCover.dataUrl;
    return;
  }
  const coverCanvas = await renderCoverCanvas({
    cover: draft.cover,
    ratio: "wechat",
    themeId: draft.themeId,
    customTheme: draft.customTheme,
    brand,
    avatarSrc: brand.avatar_data_uri,
  });
  if (seq !== wechatRenderSeq) return;
  wechatCoverCanvas = coverCanvas;
  dirtyTabs.wechat = false;
  document.getElementById("wc-cover-preview").src = canvasToPreviewUrl(coverCanvas);
}

function renderZhihuText() {
  updatePassthroughIndicators();
  document.getElementById("zh-preview-h1").textContent = draft.zhihu.title || "未填标题";
  document.getElementById("zh-preview-avatar").src = brand.avatar_data_uri || "../icons/icon-128.png";
  document.getElementById("zh-preview-author").textContent = brand.brand_name;
  document.getElementById("zh-preview-col").textContent = draft.zhihu.column
    ? `收录于专栏 · ${draft.zhihu.column}`
    : "知乎个人文章";
  document.getElementById("zh-preview-body").innerHTML = compileZhihuHtml(
    draft.zhihu.markdown,
    buildPreviewImageMap(draft.assets)
  );

  const topicsBox = document.getElementById("zh-preview-topics");
  topicsBox.innerHTML = (draft.zhihu.topics || [])
    .map((t) => `<span class="zhihu-topic-pill">${t}</span>`)
    .join("");
}

async function renderZhihuPreview() {
  renderZhihuText();
  const seq = ++zhihuRenderSeq;
  const customCover = getCustomZhihuCover();
  if (customCover) {
    zhihuCoverCanvas = null;
    dirtyTabs.zhihu = false;
    document.getElementById("zh-cover-preview").src = customCover.dataUrl;
    return;
  }
  const coverCanvas = await renderCoverCanvas({
    cover: draft.cover,
    ratio: "zhihu",
    themeId: draft.themeId,
    customTheme: draft.customTheme,
    brand,
    avatarSrc: brand.avatar_data_uri,
  });
  if (seq !== zhihuRenderSeq) return;
  zhihuCoverCanvas = coverCanvas;
  dirtyTabs.zhihu = false;
  document.getElementById("zh-cover-preview").src = canvasToPreviewUrl(coverCanvas);
}

function updateXhsCarouselDisplay() {
  const total = xhsPreviewUrls.length;
  if (!total) return;
  activeCardIdx = Math.max(0, Math.min(activeCardIdx, total - 1));
  document.getElementById("xhs-active-card").src = xhsPreviewUrls[activeCardIdx];
  document.getElementById("xhs-card-index").textContent = `${activeCardIdx + 1} / ${total}`;

  const dots = document.getElementById("xhs-dots");
  dots.innerHTML = xhsPreviewUrls
    .map((_, i) => `<span class="xhs-dot ${i === activeCardIdx ? "active" : ""}" data-dot="${i}"></span>`)
    .join("");
  dots.querySelectorAll("[data-dot]").forEach((el) => {
    el.addEventListener("click", () => {
      activeCardIdx = Number(el.dataset.dot);
      updateXhsCarouselDisplay();
    });
  });
}

function renderXhsText() {
  document.getElementById("xhs-preview-title").textContent = draft.xhs.title || "未填标题";
  document.getElementById("xhs-preview-text").textContent = draft.xhs.body || "";
  document.getElementById("xhs-preview-tags").innerHTML = (draft.xhs.tags || [])
    .map((t) => `<span class="xhs-tag-blue">#${t}</span>`)
    .join(" ");

  const pills = [];
  if (draft.xhs.original) pills.push("原创声明 ✓");
  if (draft.xhs.collection) pills.push(`合集: ${draft.xhs.collection}`);
  if (draft.xhs.contentDeclaration) pills.push(draft.xhs.contentDeclaration);
  if (draft.xhs.activity) pills.push(`活动: ${draft.xhs.activity}`);
  if (draft.xhs.scheduleTime) pills.push(`定时: ${draft.xhs.scheduleTime.replace("T", " ")}`);
  if (draft.xhs.allowCopy) pills.push("允许正文复制");
  pills.push("同步至小红书草稿箱");
  document.getElementById("xhs-preview-meta").innerHTML = pills
    .map((p) => `<span class="xhs-meta-pill">${p}</span>`)
    .join("");
}

async function renderXhsPreview() {
  renderXhsText();
  updatePassthroughIndicators();
  const seq = ++xhsRenderSeq;
  const customImgs = getCustomXhsImages();
  if (customImgs.length) {
    xhsCardCanvases = [];
    xhsPreviewUrls = customImgs.map((img) => img.dataUrl);
    dirtyTabs.xhs = false;
    updateXhsCarouselDisplay();
    return;
  }
  const cards = draft.xhs.cards || [];
  const xhsImageMap = buildPreviewImageMap(draft.assets);
  const nextItems = await Promise.all(
    cards.map(async (card, i) => {
      const canvas = await renderXhsCardCanvas({
        card,
        index: i + 1,
        total: cards.length,
        themeId: draft.themeId,
        customTheme: draft.customTheme,
        kicker: brand.kicker_default,
        brand,
        avatarSrc: brand.avatar_data_uri,
        imageMap: xhsImageMap,
      });
      return {
        name: `card-${String(i + 1).padStart(2, "0")}.png`,
        canvas,
        url: canvasToPreviewUrl(canvas),
      };
    })
  );
  if (seq !== xhsRenderSeq) return;
  xhsCardCanvases = nextItems.map(({ name, canvas }) => ({ name, canvas }));
  xhsPreviewUrls = nextItems.map((x) => x.url);
  dirtyTabs.xhs = false;
  updateXhsCarouselDisplay();
}

async function renderTabIfNeeded(tabId) {
  if (!dirtyTabs[tabId]) return;
  if (tabId === "compare") await renderThreeStyleComparison();
  else if (tabId === "wechat") await renderWechatPreview();
  else if (tabId === "zhihu") await renderZhihuPreview();
  else if (tabId === "xhs") await renderXhsPreview();
}

async function renderAll() {
  updateComplianceUI();
  renderWechatText();
  renderZhihuText();
  renderXhsText();
  markTabsDirty(["compare", "wechat", "zhihu", "xhs"]);
  setButtonDirty("btn-refresh-cover", false, "刷新封面");
  setButtonDirty("btn-refresh-xhs-cards", false, "重绘卡片");
  await renderTabIfNeeded(currentTab);
}

async function ensureWechatCoverPng() {
  const custom = getCustomWechatCover();
  if (custom) return custom;
  if (!wechatCoverCanvas || dirtyTabs.wechat) await renderWechatPreview();
  return wechatCoverCanvas ? canvasToBase64Png(wechatCoverCanvas) : null;
}

async function ensureZhihuCoverPng() {
  const custom = getCustomZhihuCover();
  if (custom) return custom;
  if (!zhihuCoverCanvas || dirtyTabs.zhihu) await renderZhihuPreview();
  return zhihuCoverCanvas ? canvasToBase64Png(zhihuCoverCanvas) : null;
}

async function ensureXhsCardsPng() {
  const custom = getCustomXhsImages();
  if (custom.length) return custom;
  if (!xhsCardCanvases.length || dirtyTabs.xhs) await renderXhsPreview();
  return xhsCardCanvases.map(({ name, canvas }) => ({
    name,
    ...canvasToBase64Png(canvas),
  }));
}

function syncBodyScrollByCursor(textarea, scrollContainer, bodyEl) {
  if (!textarea || !scrollContainer || !bodyEl) return;
  const totalLen = Math.max(1, textarea.value.length);
  const ratio = Math.min(1, Math.max(0, (textarea.selectionStart || 0) / totalLen));
  const bodyTop = Math.max(0, bodyEl.offsetTop - scrollContainer.offsetTop);
  const targetY = Math.max(0, bodyTop + bodyEl.scrollHeight * ratio - 90);
  scrollContainer.scrollTop = targetY;
}

function syncBodyScrollByTextareaScroll(textarea, scrollContainer, bodyEl) {
  if (!textarea || !scrollContainer || !bodyEl) return;
  const maxSrc = Math.max(1, textarea.scrollHeight - textarea.clientHeight);
  const ratio = Math.min(1, Math.max(0, textarea.scrollTop / maxSrc));
  const bodyTop = Math.max(0, bodyEl.offsetTop - scrollContainer.offsetTop);
  const maxDst = Math.max(0, scrollContainer.scrollHeight - scrollContainer.clientHeight);
  scrollContainer.scrollTop = Math.min(maxDst, Math.max(0, bodyTop * (1 - ratio) + maxDst * ratio));
}

function handleLiveEdit(targetEl) {
  readDraftFromInputs();
  persistDraft();
  updateComplianceUI();

  const id = targetEl?.id || "";

  // 1. Instant 0ms synchronous DOM updates for text/metadata fields (no Canvas overhead)
  if (id.startsWith("wc-")) {
    if (id === "wc-original" && !draft.wechat.original && draft.wechat.canReward) {
      draft.wechat.canReward = false;
      document.getElementById("wc-reward").checked = false;
    } else if (id === "wc-reward" && draft.wechat.canReward && !draft.wechat.original) {
      draft.wechat.original = true;
      document.getElementById("wc-original").checked = true;
    }
    if (id === "wc-md" && isUsingCustomWechatHtml()) {
      draft.wechat.useCustomHtml = false;
      persistDraft();
    }
    renderWechatText();
    const wxScroll = document.querySelector(".wx-scroll");
    const wxBody = document.getElementById("wc-preview-body");
    if (id === "wc-md") {
      syncBodyScrollByCursor(targetEl, wxScroll, wxBody);
    } else if (wxScroll) {
      wxScroll.scrollTop = 0;
    }
    return;
  }

  if (id.startsWith("zh-")) {
    renderZhihuText();
    const zhScroll = document.querySelector("#panel-zhihu .preview-col");
    const zhBody = document.getElementById("zh-preview-body");
    if (id === "zh-md") {
      syncBodyScrollByCursor(targetEl, zhScroll, zhBody);
    } else if (zhScroll) {
      zhScroll.scrollTop = id === "zh-topics" ? zhScroll.scrollHeight : 0;
    }
    return;
  }

  if (id.startsWith("xhs-") && id !== "xhs-cards-json") {
    renderXhsText();
    return;
  }

  // 2. Manual refresh for heavy Canvas images (cover text & XHS cards JSON) -> 0 typing lag
  if (id.startsWith("quick-cover-")) {
    markTabsDirty(["compare", "wechat", "zhihu"]);
    setButtonDirty("btn-refresh-cover", true, "刷新封面");
    return;
  }

  if (id === "xhs-cards-json") {
    markTabsDirty(["xhs", "compare"]);
    setButtonDirty("btn-refresh-xhs-cards", true, "重绘卡片");
    return;
  }
}

async function refreshCoverManual() {
  readDraftFromInputs();
  await persistDraft();
  markTabsDirty(["compare", "wechat", "zhihu"]);
  setButtonDirty("btn-refresh-cover", false, "刷新封面");
  await renderTabIfNeeded(currentTab);
  showToast("✓ 封面预览已刷新");
}

async function refreshXhsCardsManual() {
  const raw = document.getElementById("xhs-cards-json").value;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.length) {
      showToast("卡片 JSON 必须是非空数组", true);
      return;
    }
    draft.xhs.cards = parsed;
  } catch (err) {
    showToast(`卡片 JSON 语法错误：${err.message}`, true);
    return;
  }
  draft.xhs.useCustomImages = false;
  await persistDraft();
  updateComplianceUI();
  markTabsDirty(["xhs", "compare"]);
  setButtonDirty("btn-refresh-xhs-cards", false, "重绘卡片");
  await renderXhsPreview();
  showToast(`✓ 已重绘 ${draft.xhs.cards.length} 张 3:4 卡片`);
}

function downloadDataUrl(dataUrl, filename) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function bindTabs() {
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });
}

function bindSourceWorkflow() {
  document.getElementById("btn-load-demo-source").addEventListener("click", () => {
    draft.sourceMarkdown = DEMO_SOURCE_MD;
    document.getElementById("src-md").value = DEMO_SOURCE_MD;
    document.getElementById("src-word-count").textContent = `${countReadableWords(DEMO_SOURCE_MD)} 字`;
    persistDraft();
  });

  document.getElementById("btn-clear-source").addEventListener("click", () => {
    draft.sourceMarkdown = "";
    document.getElementById("src-md").value = "";
    document.getElementById("src-word-count").textContent = "0 字";
    persistDraft();
  });

  document.getElementById("btn-rule-split").addEventListener("click", async () => {
    const src = document.getElementById("src-md").value.trim();
    if (!src) {
      showBanner("source-status", false, "请先在上方粘贴你的唯一源稿 Markdown。");
      showToast("请先输入源稿内容", true);
      return;
    }
    const split = splitSourceByRules(src, {
      targetPlatforms: draft.targetPlatforms,
      brand,
      themeId: draft.themeId,
    });
    const nextDraft = { ...draft, ...split };
    const curRec = inboxDrafts.find((r) => r.id === activeDraftId);
    const alreadySynced = curRec && Object.values(curRec.syncStatus || {}).some((s) => s.status === "synced");
    if (alreadySynced || curRec?.origin === "mcp") {
      await createInboxRecord(nextDraft, "rule", "📝 规则拆分");
    } else {
      draft = nextDraft;
      if (curRec) {
        curRec.origin = "rule";
        curRec.originLabel = "📝 规则拆分";
      }
      await persistDraft();
    }
    activeCardIdx = 0;
    populateInputsFromDraft();
    await renderAll();
    const platNames = draft.targetPlatforms
      .map((id) => listPlatforms().find((p) => p.id === id)?.shortName || id)
      .join(" / ");
    const msg = `✓ 已按规则生成 ${platNames} 草稿（含 ${draft.xhs.cards.length} 张卡片 · 质检 ${lastCompliance.errorCount} 错误）`;
    showBanner("source-status", true, msg);
    switchTab("compare");
    showToast(msg);
  });

  document.getElementById("btn-copy-prompt").addEventListener("click", async (e) => {
    const src = document.getElementById("src-md").value;
    const prompt = buildAdaptationPrompt(src, {
      targetPlatforms: draft.targetPlatforms,
      brand,
    });
    await copyText(prompt, e.currentTarget, "✓ 已复制提示词");
    const msg = "✓ 已复制完整提示词（含工具用法、所选平台规范、JSON 协议与源稿），发给任意 AI 后把 JSON 粘回右侧导入即可。";
    showBanner("source-status", true, msg);
    showToast("✓ 已复制 AI 改写提示词");
  });

  document.getElementById("btn-fill-current-json").addEventListener("click", () => {
    const exportObj = {
      themeId: draft.themeId,
      targetPlatforms: draft.targetPlatforms,
      cover: draft.cover,
      wechat: draft.wechat,
      zhihu: draft.zhihu,
      xhs: draft.xhs,
      platforms: draft.platforms || {},
    };
    document.getElementById("import-json-input").value = JSON.stringify(exportObj, null, 2);
  });

  document.getElementById("btn-import-json").addEventListener("click", async () => {
    const raw = document.getElementById("import-json-input").value;
    const res = parseImportedBundle(raw, draft);
    if (!res.ok) {
      showBanner("import-status", false, `✗ ${res.error}`);
      showToast(res.error, true);
      return;
    }
    activeCardIdx = 0;
    await createInboxRecord(res.draft, "import", "📥 JSON 导入");
    populateInputsFromDraft();
    await renderAll();
    const msg = `✓ ${res.summary}（质检：${lastCompliance.errorCount} 错误 / ${lastCompliance.warnCount} 提醒）`;
    showBanner("import-status", true, msg);
    switchTab("compare");
    showToast(msg);
  });

  document.getElementById("btn-jump-compare").addEventListener("click", () => switchTab("compare"));

  document.getElementById("btn-copy-harness-prompt").addEventListener("click", async (e) => {
    const src = document.getElementById("src-md").value;
    const prompt = buildHarnessPrompt(src, { targetPlatforms: draft.targetPlatforms });
    await copyText(prompt, e.currentTarget, "✓ 已复制 Harness 提示词");
  });
}

function bindModals() {
  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById(btn.dataset.close).classList.add("hidden");
    });
  });

  document.getElementById("btn-compliance").addEventListener("click", () => {
    const body = document.getElementById("compliance-detail");
    if (!lastCompliance || !lastCompliance.issues.length) {
      body.innerHTML =
        '<p style="color:#00f0b5;font-weight:700;">✓ 当前所选平台红线、字数与本地隐私词表检查通过，0 错误、0 警告！</p>';
    } else {
      body.innerHTML = lastCompliance.issues
        .map(
          (i) =>
            `<div class="issue-item ${i.level.toLowerCase()}"><strong>[${i.level}] ${i.scope}</strong>：${i.message}</div>`
        )
        .join("");
    }
    document.getElementById("modal-compliance").classList.remove("hidden");
  });

  document.getElementById("btn-brand-modal").addEventListener("click", () => {
    document.getElementById("brand-name").value = brand.brand_name || "";
    document.getElementById("brand-kicker").value = brand.kicker_default || "";
    document.getElementById("brand-tagline").value = brand.tagline || "";
    document.getElementById("brand-short-sub").value = brand.short_sub || "";
    document.getElementById("brand-privacy-list").value = privacyBlocklistRaw;
    const avPrev = document.getElementById("brand-avatar-preview");
    if (avPrev) avPrev.src = brand.avatar_data_uri || "../icons/icon-128.png";
    document.getElementById("modal-brand").classList.remove("hidden");
  });

  document.getElementById("brand-avatar-file").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      brand.avatar_data_uri = String(reader.result || "");
      const avPrev = document.getElementById("brand-avatar-preview");
      if (avPrev) avPrev.src = brand.avatar_data_uri;
    };
    reader.readAsDataURL(file);
  });

  document.getElementById("btn-save-brand").addEventListener("click", async () => {
    const prevName = brand.brand_name;
    const prevSub = brand.short_sub;
    const prevKicker = brand.kicker_default;

    brand.brand_name = document.getElementById("brand-name").value.trim() || "AgentPress";
    brand.kicker_default = document.getElementById("brand-kicker").value.trim() || "AGENTPRESS";
    brand.tagline = document.getElementById("brand-tagline").value.trim();
    brand.short_sub = document.getElementById("brand-short-sub").value.trim();
    privacyBlocklistRaw = document.getElementById("brand-privacy-list").value;

    // Propagate brand updates immediately into current draft defaults so changes are visible right away
    if (!draft.wechat.author || draft.wechat.author === prevName || draft.wechat.author === "AgentPress") {
      draft.wechat.author = brand.brand_name;
    }
    if (
      !draft.cover.footer_tag ||
      draft.cover.footer_tag === prevSub ||
      draft.cover.footer_tag === "开源多平台创作工作台"
    ) {
      draft.cover.footer_tag = brand.short_sub;
    }
    if (
      !draft.cover.badge ||
      draft.cover.badge === prevKicker ||
      draft.cover.badge === "OPEN SOURCE · AGENTPRESS"
    ) {
      draft.cover.badge = brand.kicker_default;
    }

    if (chrome?.storage?.local) {
      await chrome.storage.local.set({
        brandConfig: brand,
        privacyBlocklist: privacyBlocklistRaw,
      });
    }
    await persistDraft();
    populateInputsFromDraft();
    document.getElementById("modal-brand").classList.add("hidden");
    await renderAll();
    showToast("✓ 品牌配置已生效（封面、署名、专栏与卡片已同步更新）");
  });

  document.getElementById("btn-open-sync").addEventListener("click", () => {
    updateComplianceUI();
    if (lastCompliance.errorCount > 0) {
      document.getElementById("btn-compliance").click();
      return;
    }
    renderSyncPlatformChecks();
    const runBtn = document.getElementById("btn-run-sync");
    runBtn.disabled = false;
    runBtn.dataset.state = "idle";
    runBtn.textContent = "开始填入草稿箱";
    document.getElementById("sync-progress").classList.add("hidden");
    document.getElementById("modal-sync").classList.remove("hidden");
  });

  document.getElementById("btn-run-sync").addEventListener("click", () => {
    const runBtn = document.getElementById("btn-run-sync");
    if (runBtn.dataset.state === "done") {
      document.getElementById("modal-sync").classList.add("hidden");
      return;
    }
    runSyncSelectedPlatforms();
  });
}

let cachedPlatformOptions = null;
const comboOptionMap = {
  "wc-collection": [],
  "zh-column": [],
  "xhs-collection": [],
  "xhs-activity": [],
};

function closeAllComboMenus() {
  document.querySelectorAll(".combo-menu").forEach((m) => m.classList.add("hidden"));
}

function renderComboMenu(inputId) {
  const menu = document.getElementById(`${inputId}-menu`);
  const input = document.getElementById(inputId);
  if (!menu || !input) return;
  const list = comboOptionMap[inputId] || [];
  menu.innerHTML = "";
  if (!list.length) {
    const empty = document.createElement("div");
    empty.className = "combo-empty";
    empty.textContent = "暂未拉取到后台选项（请点顶部「同步选项」，或直接手填）";
    menu.appendChild(empty);
    return;
  }
  const cur = input.value.trim();
  for (const label of list) {
    const item = document.createElement("button");
    item.type = "button";
    item.className = `combo-item${cur === label ? " selected" : ""}`;
    const labelSpan = document.createElement("span");
    labelSpan.textContent = label;
    item.appendChild(labelSpan);
    if (cur === label) {
      const tickSpan = document.createElement("span");
      tickSpan.textContent = "✓";
      item.appendChild(tickSpan);
    }
    item.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      input.value = label;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      closeAllComboMenus();
    });
    menu.appendChild(item);
  }
  if (cur) {
    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "combo-item clear-item";
    clearBtn.textContent = "清空 / 不选";
    clearBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      input.value = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      closeAllComboMenus();
    });
    menu.appendChild(clearBtn);
  }
}

function bindComboDropdowns() {
  document.querySelectorAll(".combo-toggle").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const targetId = btn.dataset.target;
      const menu = document.getElementById(`${targetId}-menu`);
      if (!menu) return;
      const wasHidden = menu.classList.contains("hidden");
      closeAllComboMenus();
      if (wasHidden) {
        renderComboMenu(targetId);
        menu.classList.remove("hidden");
      }
    });
  });

  for (const inputId of Object.keys(comboOptionMap)) {
    const input = document.getElementById(inputId);
    if (!input) continue;
    input.addEventListener("focus", () => {
      if ((comboOptionMap[inputId] || []).length) {
        closeAllComboMenus();
        renderComboMenu(inputId);
        document.getElementById(`${inputId}-menu`)?.classList.remove("hidden");
      }
    });
  }

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".combo-wrap")) {
      closeAllComboMenus();
    }
  });
}

function applyPlatformOptionsToUI(r = {}) {
  const wcCols = r.weixin?.collections || [];
  const zhCols = r.zhihu?.columns || [];
  const xhsCols = r.xiaohongshu?.collections || [];
  const xhsActs = r.xiaohongshu?.activities || [];

  comboOptionMap["wc-collection"] = wcCols.map((c) => String(c.title || "").trim()).filter(Boolean);
  comboOptionMap["zh-column"] = zhCols.map((c) => String(c.title || "").trim()).filter(Boolean);
  comboOptionMap["xhs-collection"] = xhsCols.map((c) => String(c.title || "").trim()).filter(Boolean);
  comboOptionMap["xhs-activity"] = xhsActs.map((a) => String(a || "").trim()).filter(Boolean);

  return { wcCols, zhCols, xhsCols, xhsActs };
}

async function fetchLivePlatformOptions() {
  const btn = document.getElementById("btn-fetch-options");
  btn.textContent = "拉取中...";
  const resp = await rpc("press.list_options", { platform: "all" });
  btn.textContent = "同步选项";
  if (!resp.ok) {
    showToast(`拉取选项失败：${resp.error}`, true);
    return;
  }
  const r = resp.result || {};
  const { wcCols, zhCols, xhsCols, xhsActs } = applyPlatformOptionsToUI(r);
  cachedPlatformOptions = {
    weixin: { collections: wcCols },
    zhihu: { columns: zhCols },
    xiaohongshu: { collections: xhsCols, activities: xhsActs },
  };
  if (chrome?.storage?.local) {
    await chrome.storage.local.set({ cachedPlatformOptions }).catch(() => {});
  }

  btn.textContent = "✓ 已同步";
  setTimeout(() => (btn.textContent = "同步选项"), 1800);
  showToast(
    `✓ 后台选项已同步：公众号 ${wcCols.length} 合集 · 知乎 ${zhCols.length} 专栏 · 小红书 ${xhsCols.length} 合集 / ${xhsActs.length} 活动`
  );
}

async function executeDraftSyncForPlatforms(picked, appendLine = () => {}) {
  const results = {};
  let failCount = 0;

  if (picked.has("weixin")) {
    appendLine("⏳ 正在编码 2.35:1 封面并推送微信公众号草稿...");
    const wcCoverPng = await ensureWechatCoverPng();
    const wcContentHtml = isUsingCustomWechatHtml()
      ? draft.wechat.content_html
      : compileWechatInlineHtml(draft.wechat.markdown, draft.themeId, draft.customTheme);
    const wcBodyImages = collectBodyImagesForHtml(wcContentHtml, draft.assets);
    const resp = await rpc("wechat.save_draft", {
      title: draft.wechat.title,
      author: draft.wechat.author || brand.brand_name,
      digest: draft.wechat.digest,
      content_html: wcContentHtml,
      images: wcBodyImages,
      cover: wcCoverPng
        ? {
            name: wcCoverPng.name || "cover-wechat.png",
            mimeType: wcCoverPng.mimeType || "image/png",
            base64: wcCoverPng.base64,
          }
        : null,
      collection: draft.wechat.collection,
      original: draft.wechat.original,
      can_reward: draft.wechat.canReward,
      platform_recommend: draft.wechat.platformRecommend,
      open_comment: draft.wechat.openComment,
      only_fans_comment: draft.wechat.onlyFansComment,
      claim_source_type: draft.wechat.claimSourceType,
      source_url: draft.wechat.sourceUrl,
    });
    results.weixin = resp.ok ? { ok: true, ...resp.result } : { ok: false, error: resp.error };
    if (resp.ok) {
      appendLine(
        `✅ <strong>微信公众号草稿已存好</strong> → <a href="${resp.result.editUrl}" target="_blank">打开编辑页扫码发表</a>`
      );
    } else {
      failCount++;
      appendLine(`❌ 微信公众号失败：${resp.error}`);
    }
  }

  if (picked.has("zhihu")) {
    appendLine("⏳ 正在编码 16:9 封面并推送知乎专栏草稿...");
    const zhCoverPng = await ensureZhihuCoverPng();
    const zhContentHtml = compileZhihuHtml(draft.zhihu.markdown);
    const zhBodyImages = collectBodyImagesForHtml(zhContentHtml, draft.assets);
    const resp = await rpc("zhihu.save_draft", {
      title: draft.zhihu.title,
      content_html: zhContentHtml,
      images: zhBodyImages,
      cover: zhCoverPng
        ? {
            name: zhCoverPng.name || "cover-zhihu.png",
            mimeType: zhCoverPng.mimeType || "image/png",
            base64: zhCoverPng.base64,
          }
        : null,
      topics: (draft.zhihu.topics || []).slice(0, 3),
      column: draft.zhihu.column,
      disclaimer_type: draft.zhihu.disclaimer,
      comment_permission: draft.zhihu.commentPermission,
      question_url: draft.zhihu.questionUrl,
      schedule_time: draft.zhihu.scheduleTime,
    });
    results.zhihu = resp.ok ? { ok: true, ...resp.result } : { ok: false, error: resp.error };
    if (resp.ok) {
      appendLine(
        `✅ <strong>知乎草稿已存好</strong>（已绑 ${resp.result.boundTopics?.length || 0} 个话题）→ <a href="${resp.result.editUrl}" target="_blank">打开知乎编辑页点发布</a>`
      );
    } else {
      failCount++;
      appendLine(`❌ 知乎失败：${resp.error}`);
    }
  }

  if (picked.has("xiaohongshu")) {
    appendLine("⏳ 正在导出 3:4 卡片 PNG 并在小红书原生图文页填表...");
    const xhsPngs = await ensureXhsCardsPng();
    const resp = await rpc("xhs.fill_note", {
      title: draft.xhs.title,
      content: draft.xhs.body,
      tags: draft.xhs.tags,
      images: xhsPngs.map((c) => ({
        name: c.name,
        mimeType: c.mimeType || "image/png",
        base64: c.base64,
      })),
      collection: draft.xhs.collection,
      original: draft.xhs.original,
      content_declaration: draft.xhs.contentDeclaration,
      location: draft.xhs.location,
      activity: draft.xhs.activity,
      allow_copy: draft.xhs.allowCopy,
      schedule_time: draft.xhs.scheduleTime ? draft.xhs.scheduleTime.replace("T", " ") : "",
      mode: "fill_only",
    });
    results.xiaohongshu = resp.ok ? { ok: true, ...resp.result } : { ok: false, error: resp.error };
    if (resp.ok) {
      const boxUrl = resp.result.draftBoxUrl || "https://creator.xiaohongshu.com/new/note-manager";
      const warnSuffix =
        Array.isArray(resp.result.warnings) && resp.result.warnings.length
          ? `；提示：${resp.result.warnings.join("；")}`
          : "";
      appendLine(
        `✅ <strong>小红书原生页已填好</strong>（已自动滚至底部，请核对一眼后亲手点「暂存离开」或「发布」${warnSuffix}）→ <a href="${boxUrl}" target="_blank">小红书草稿箱</a>`
      );
    } else {
      failCount++;
      appendLine(`❌ 小红书失败：${resp.error}`);
    }
  }

  // Flag any custom registered platforms that do not yet have a built-in Studio draft sync handler
  for (const pid of picked) {
    if (!["weixin", "zhihu", "xiaohongshu"].includes(pid)) {
      failCount++;
      const msg = `扩展平台「${pid}」尚未接入 Studio 自动填草稿处理器，请通过其专属适配器或手动粘贴。`;
      results[pid] = { ok: false, error: msg };
      appendLine(`⚠ ${msg}`);
    }
  }

  return { results, failCount };
}

async function runSyncSelectedPlatforms() {
  const runBtn = document.getElementById("btn-run-sync");
  if (runBtn.dataset.state === "running") return;

  const logEl = document.getElementById("sync-progress");
  logEl.classList.remove("hidden");
  logEl.innerHTML = "正在安全填入所选平台草稿箱（仅存草稿，绝不自动公开发布）...<br/>";

  const checks = Array.from(document.querySelectorAll(".sync-plat-chk"));
  const picked = new Set(checks.filter((c) => c.checked).map((c) => c.dataset.platId));
  if (!picked.size) {
    logEl.innerHTML = "请至少勾选一个目标平台。";
    return;
  }

  runBtn.disabled = true;
  runBtn.dataset.state = "running";
  runBtn.textContent = "正在填入草稿箱...";
  checks.forEach((c) => (c.disabled = true));

  const appendLine = (htmlStr) => {
    logEl.innerHTML += htmlStr + "<br/>";
    logEl.scrollTop = logEl.scrollHeight;
  };

  let failCount = 0;
  try {
    const syncOut = await executeDraftSyncForPlatforms(picked, appendLine);
    failCount = syncOut.failCount;
    appendLine(
      failCount === 0
        ? "<br/><strong>🎉 全部所选平台已填入草稿箱！点击上方链接复核后手动发布即可。</strong>"
        : `<br/><strong>⚠ 已处理完毕（${failCount} 个平台失败，其余已存入草稿箱）。</strong>`
    );
  } finally {
    checks.forEach((c) => (c.disabled = false));
    runBtn.disabled = false;
    runBtn.dataset.state = failCount === 0 ? "done" : "idle";
    runBtn.textContent = failCount === 0 ? "✓ 完成并关闭" : "重试填入草稿箱";
  }
}

async function init() {
  await loadState();
  populateInputsFromDraft();
  if (cachedPlatformOptions) {
    applyPlatformOptionsToUI(cachedPlatformOptions);
  }
  bindComboDropdowns();
  bindTabs();
  bindSourceWorkflow();

  const initialTab = new URLSearchParams(window.location.search).get("tab");
  if (initialTab) {
    switchTab(initialTab, false);
  }
  bindModals();

  // Live edit listeners (exclude modals, import box, platform checkboxes)
  document.querySelectorAll("input, textarea, select").forEach((el) => {
    if (
      el.closest(".modal") ||
      el.id === "wc-dark-sim" ||
      el.id === "import-json-input" ||
      el.classList.contains("src-plat-chk") ||
      el.classList.contains("sync-plat-chk")
    ) {
      return;
    }
    el.addEventListener("input", (e) => handleLiveEdit(e.currentTarget));
    el.addEventListener("change", (e) => handleLiveEdit(e.currentTarget));
  });

  // Sync editor scroll -> preview scroll for WeChat & Zhihu
  const wcMdEl = document.getElementById("wc-md");
  wcMdEl.addEventListener("scroll", () => {
    syncBodyScrollByTextareaScroll(
      wcMdEl,
      document.querySelector(".wx-scroll"),
      document.getElementById("wc-preview-body")
    );
  });
  const zhMdEl = document.getElementById("zh-md");
  zhMdEl.addEventListener("scroll", () => {
    syncBodyScrollByTextareaScroll(
      zhMdEl,
      document.querySelector("#panel-zhihu .preview-col"),
      document.getElementById("zh-preview-body")
    );
  });

  document.getElementById("wc-dark-sim").addEventListener("change", (e) => {
    document.getElementById("wc-phone").classList.toggle("dark-sim", e.target.checked);
  });

  document.querySelectorAll("#wc-zoom-group [data-wc-zoom]").forEach((btn) => {
    btn.addEventListener("click", () => {
      wechatZoomMode = btn.dataset.wcZoom || "auto";
      document.querySelectorAll("#wc-zoom-group [data-wc-zoom]").forEach((b) =>
        b.classList.toggle("active", b === btn)
      );
      updateWechatPhoneScale();
    });
  });
  window.addEventListener("resize", () => requestAnimationFrame(updateWechatPhoneScale));

  document.getElementById("btn-refresh-cover").addEventListener("click", refreshCoverManual);
  for (const cid of ["quick-cover-badge", "quick-cover-title", "quick-cover-sub"]) {
    document.getElementById(cid).addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        refreshCoverManual();
      }
    });
  }

  document.getElementById("btn-refresh-xhs-cards").addEventListener("click", refreshXhsCardsManual);
  document.getElementById("xhs-cards-json").addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      refreshXhsCardsManual();
    }
  });

  document.getElementById("xhs-prev").addEventListener("click", () => {
    activeCardIdx = (activeCardIdx - 1 + xhsPreviewUrls.length) % Math.max(1, xhsPreviewUrls.length);
    updateXhsCarouselDisplay();
  });

  document.getElementById("xhs-next").addEventListener("click", () => {
    activeCardIdx = (activeCardIdx + 1) % Math.max(1, xhsPreviewUrls.length);
    updateXhsCarouselDisplay();
  });

  // Reversible segmented toggles for AI passthrough vs built-in templates (never destructive!)
  const setWcHtmlMode = async (useCustom) => {
    draft.wechat.useCustomHtml = useCustom;
    await persistDraft();
    renderWechatText();
  };
  document.getElementById("btn-wc-mode-html")?.addEventListener("click", () => setWcHtmlMode(true));
  document.getElementById("btn-wc-mode-md")?.addEventListener("click", () => setWcHtmlMode(false));

  const setWcCoverMode = async (useCustom) => {
    draft.cover.useWechatCustomImage = useCustom;
    await persistDraft();
    markTabsDirty(["wechat", "compare"]);
    await renderTabIfNeeded(currentTab);
  };
  document.getElementById("btn-wc-cover-custom")?.addEventListener("click", () => setWcCoverMode(true));
  document.getElementById("btn-wc-cover-tpl")?.addEventListener("click", () => setWcCoverMode(false));

  const setZhCoverMode = async (useCustom) => {
    draft.cover.useZhihuCustomImage = useCustom;
    await persistDraft();
    markTabsDirty(["zhihu", "compare"]);
    await renderTabIfNeeded(currentTab);
  };
  document.getElementById("btn-zh-cover-custom")?.addEventListener("click", () => setZhCoverMode(true));
  document.getElementById("btn-zh-cover-tpl")?.addEventListener("click", () => setZhCoverMode(false));

  const setXhsImgsMode = async (useCustom) => {
    draft.xhs.useCustomImages = useCustom;
    activeCardIdx = 0;
    await persistDraft();
    markTabsDirty(["xhs", "compare"]);
    await renderTabIfNeeded(currentTab);
  };
  document.getElementById("btn-xhs-imgs-custom")?.addEventListener("click", () => setXhsImgsMode(true));
  document.getElementById("btn-xhs-imgs-tpl")?.addEventListener("click", () => setXhsImgsMode(false));

  const jumpEditCover = () => {
    switchTab("compare");
    const input = document.getElementById("quick-cover-title");
    if (input) {
      input.focus();
      input.select();
    }
  };
  document.getElementById("btn-edit-wc-cover").addEventListener("click", jumpEditCover);
  document.getElementById("btn-edit-zh-cover").addEventListener("click", jumpEditCover);

  document.getElementById("btn-dl-wc-cover").addEventListener("click", async () => {
    const png = await ensureWechatCoverPng();
    if (png) downloadDataUrl(png.dataUrl, "cover-wechat.png");
  });

  document.getElementById("btn-dl-zh-cover").addEventListener("click", async () => {
    const png = await ensureZhihuCoverPng();
    if (png) downloadDataUrl(png.dataUrl, "cover-zhihu.png");
  });

  document.getElementById("btn-dl-all-cards").addEventListener("click", async () => {
    const pngs = await ensureXhsCardsPng();
    pngs.forEach((c, idx) => {
      setTimeout(() => downloadDataUrl(c.dataUrl, c.name), idx * 180);
    });
  });

  document.getElementById("btn-export-draft").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    downloadDataUrl(url, `agentpress-draft-${Date.now()}.json`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  document.getElementById("btn-inbox").addEventListener("click", async () => {
    // Clear unread dots when user opens the inbox
    let changed = false;
    for (const r of inboxDrafts) {
      if (r.unread) {
        r.unread = false;
        changed = true;
      }
    }
    if (changed) {
      updateInboxBadge();
      await persistInbox();
    }
    renderInboxList();
    document.getElementById("drawer-inbox").classList.remove("hidden");
  });

  document.getElementById("drawer-inbox").addEventListener("click", (e) => {
    if (e.target.id === "drawer-inbox") {
      document.getElementById("drawer-inbox").classList.add("hidden");
    }
  });

  document.querySelectorAll("#inbox-filters .filter-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      inboxFilter = btn.dataset.filter || "all";
      document.querySelectorAll("#inbox-filters .filter-chip").forEach((b) =>
        b.classList.toggle("active", b === btn)
      );
      renderInboxList();
    });
  });

  document.getElementById("btn-new-draft").addEventListener("click", async () => {
    const blank = normalizeFullDraft({
      sourceMarkdown: "",
      targetPlatforms: listPlatforms().map((p) => p.id),
      themeId: draft.themeId === "custom" ? "cyber-dark" : draft.themeId,
      customTheme: null,
      cover: { badge: brand.kicker_default, title: "新文章标题", subtitle: "", footer_tag: brand.short_sub, wechatImage: null, zhihuImage: null },
      wechat: { title: "", author: brand.brand_name, digest: "", collection: "", original: true, openComment: true, sourceUrl: "", markdown: "", content_html: "" },
      zhihu: { title: "", column: "", disclaimer: "", topics: [], markdown: "" },
      xhs: { title: "", body: "", tags: [], collection: "", original: true, contentDeclaration: "", location: "", activity: "", allowCopy: true, mode: "draft", cards: [], customImages: [] },
      platforms: {},
    });
    await createInboxRecord(blank, "manual", "✏️ 手动新建");
    populateInputsFromDraft();
    switchTab("source");
    await renderAll();
    document.getElementById("drawer-inbox").classList.add("hidden");
    showToast("已新建空白稿件");
  });

  document.getElementById("btn-fetch-options").addEventListener("click", fetchLivePlatformOptions);

  // Listen for live AI push via MCP `press_open_studio`, `press_sync_studio_draft` & sync status updates
  if (chrome?.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg.type === "studio:inbox_updated" && Array.isArray(msg.studioDrafts)) {
        inboxDrafts = msg.studioDrafts;
        if (msg.activeDraftId) activeDraftId = msg.activeDraftId;
        updateInboxBadge();
        renderInboxList();
        return false;
      }

      if (msg.type === "studio:sync_draft") {
        (async () => {
          try {
            updateComplianceUI();
            if (lastCompliance && lastCompliance.errorCount > 0) {
              sendResponse({
                ok: false,
                error: `合规质检未通过（${lastCompliance.errorCount} 项红线错误），请先修复后再同步草稿箱`,
              });
              return;
            }
            const targets =
              Array.isArray(msg.platforms) && msg.platforms.length
                ? normalizeTargetPlatforms(msg.platforms)
                : normalizeTargetPlatforms(draft.targetPlatforms);
            const { results, failCount } = await executeDraftSyncForPlatforms(new Set(targets));
            sendResponse({
              ok: true,
              result: {
                draftId: activeDraftId,
                themeId: draft.themeId,
                platforms: targets,
                failCount,
                results,
                note: "全部操作仅写入各平台草稿箱，物理不触发公开群发或发布。",
              },
            });
          } catch (err) {
            sendResponse({ ok: false, error: String(err?.message || err) });
          }
        })();
        return true;
      }

      if (msg.type === "studio:hydrate" && (msg.draft || msg.brand)) {
        (async () => {
          try {
            if (msg.brand && typeof msg.brand === "object") {
              brand = { ...DEFAULT_BRAND, ...brand, ...msg.brand };
              const bn = document.getElementById("brand-name");
              const bk = document.getElementById("brand-kicker");
              const bt = document.getElementById("brand-tagline");
              const bs = document.getElementById("brand-short-sub");
              if (bn) bn.value = brand.brand_name || "";
              if (bk) bk.value = brand.kicker_default || "";
              if (bt) bt.value = brand.tagline || "";
              if (bs) bs.value = brand.short_sub || "";
            }
            if (msg.draft) {
              const res = parseImportedBundle(JSON.stringify(msg.draft), createEmptyDraftShell());
              const nextData = res.ok ? res.draft : normalizeFullDraft(msg.draft);
              if (chrome?.storage?.local) {
                const stored = await chrome.storage.local.get(["studioDrafts", "activeDraftId"]);
                if (Array.isArray(stored.studioDrafts) && stored.studioDrafts.length) {
                  inboxDrafts = stored.studioDrafts;
                  activeDraftId = msg.record?.id || stored.activeDraftId || inboxDrafts[0].id;
                  const rec = inboxDrafts.find((r) => r.id === activeDraftId);
                  if (rec) {
                    rec.data = nextData;
                    rec.unread = true;
                  }
                }
              }
              draft = nextData;
              activeCardIdx = 0;
              await persistInbox();
              updateInboxBadge();
              populateInputsFromDraft();
              if (msg.focusTab) switchTab(msg.focusTab, false);
              await renderAll();
              renderInboxList();
              showToast(`🤖 收到 AI 新推送：《${deriveDraftTitle(draft)}》，已存入稿件箱`);
            } else {
              populateInputsFromDraft();
              await renderAll();
              showToast(`✓ 个人品牌配置已同步更新为：${brand.brand_name}`);
            }
            sendResponse({ ok: true });
          } catch (err) {
            sendResponse({ ok: false, error: err?.message || String(err) });
          }
        })();
        return true;
      }
      return false;
    });
  }

  await renderAll();
  requestAnimationFrame(updateWechatPhoneScale);
}

init();
