/**
 * AgentPress Multi-Platform Compliance & Local Privacy Gate (Pure JS)
 *
 * Shared by both `studio.html` (real-time live badge) and MCP `press_check_compliance`.
 * 100% local — custom privacy blocklist stays strictly in `chrome.storage.local`.
 */

const XHS_URL_RE = /(https?:\/\/\S+|www\.\S+|\b[\w-]+\.(?:com|cn|org|io|dev|net|ai|me)\b)/i;

const XHS_FORBIDDEN_WORDS = [
  "微信",
  "公众号",
  "vx",
  "v信",
  "加我",
  "私信领",
  "私信发",
  "主页领",
  "扫码",
  "二维码",
  "关注同名",
  "公号",
  "微信号",
];

const HYPE_WORDS = ["震惊", "吊打", "10倍效率", "彻底颠覆", "全网最强"];

const WECHAT_EXT_LINK_RE = /(?<!!)\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g;
const LOCAL_PATH_RE = /([A-Za-z]:\\(?:Users|Documents)|\/Users\/[A-Za-z0-9_.-]+\/|\/home\/[A-Za-z0-9_.-]+\/)/;
const SECRET_RE = /\b(sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|Bearer\s+[A-Za-z0-9._-]{16,})\b/;

export function countReadableWords(text) {
  const cleaned = String(text || "").replace(/<!--[\s\S]*?-->/g, "");
  const cjk = (cleaned.match(/[\u4e00-\u9fff]/g) || []).length;
  const latin = (cleaned.match(/[A-Za-z0-9_]+/g) || []).length;
  return cjk + latin;
}

function scanPrivacyAndHype(text, scope, blocklist, issues) {
  const str = String(text || "");
  if (!str.trim()) return;
  if (LOCAL_PATH_RE.test(str)) {
    issues.push({
      level: "ERROR",
      scope,
      message: "疑似包含本机绝对路径（如 C:\\Users\\...），请脱敏为通用路径",
    });
  }
  if (SECRET_RE.test(str)) {
    issues.push({
      level: "ERROR",
      scope,
      message: "疑似包含真实密钥或 Bearer Token，请立即替换为占位符",
    });
  }
  const lower = str.toLowerCase();
  for (const raw of blocklist || []) {
    const word = String(raw || "").trim();
    if (word && lower.includes(word.toLowerCase())) {
      issues.push({
        level: "ERROR",
        scope,
        message: `命中本地私有隐私词表（「${word[0]}***」），请移除敏感信息`,
      });
    }
  }
  const clean = str.replace(/<!--[\s\S]*?-->/g, "");
  for (const hw of HYPE_WORDS) {
    if (clean.includes(hw)) {
      issues.push({
        level: "WARN",
        scope,
        message: `检测到营销词汇「${hw}」，建议换用克制的工程表述`,
      });
    }
  }
}

function flattenCardStrings(cards) {
  const out = [];
  function walk(node, path) {
    if (Array.isArray(node)) {
      node.forEach((item, idx) => walk(item, `${path}[${idx}]`));
    } else if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) {
        if (["type", "num", "id", "image", "image_key", "asset"].includes(k)) continue;
        walk(v, path ? `${path}.${k}` : k);
      }
    } else if (typeof node === "string" && node.trim()) {
      out.push([path, node]);
    }
  }
  walk(cards || [], "cards");
  return out;
}

export function checkBundle({
  cover = null,
  wechatTitle = "",
  wechatDigest = "",
  wechatMd = "",
  wechatHtml = "",
  zhihuTitle = "",
  zhihuMd = "",
  xhsTitle = "",
  xhsBody = "",
  xhsTags = [],
  cards = [],
  targetPlatforms = null,
  extraPlatforms = null,
  customBlocklist = [],
} = {}) {
  const issues = [];
  const activeSet =
    Array.isArray(targetPlatforms) && targetPlatforms.length
      ? new Set(targetPlatforms.map((p) => String(p).toLowerCase()))
      : null;
  const isEnabled = (id, alias) => !activeSet || activeSet.has(id) || (alias && activeSet.has(alias));

  const checkWechat = isEnabled("weixin", "wechat");
  const checkZhihu = isEnabled("zhihu");
  const checkXhs = isEnabled("xiaohongshu", "xhs");

  // 1. Privacy & hype scan across cover, active platforms, cards (+ any extensible custom platforms)
  if (cover && typeof cover === "object") {
    const coverText = [cover.badge, cover.title, cover.subtitle, cover.footer_tag].filter(Boolean).join("\n");
    if (coverText) scanPrivacyAndHype(coverText, "封面文案", customBlocklist, issues);
  }
  if (checkWechat) {
    scanPrivacyAndHype(`${wechatTitle}\n${wechatDigest}\n${wechatMd}`, "微信公众号", customBlocklist, issues);
    if (wechatHtml && String(wechatHtml).trim()) {
      const strippedHtml = String(wechatHtml).replace(/<[^>]+>/g, " ");
      scanPrivacyAndHype(strippedHtml, "微信公众号(自定义HTML)", customBlocklist, issues);
    }
  }
  if (checkZhihu) scanPrivacyAndHype(`${zhihuTitle}\n${zhihuMd}`, "知乎专栏", customBlocklist, issues);
  if (checkXhs) {
    const tagsLine = (xhsTags || []).map((t) => `#${String(t).replace(/^#/, "")}`).join(" ");
    scanPrivacyAndHype(`${xhsTitle}\n${xhsBody}\n${tagsLine}`, "小红书文案", customBlocklist, issues);
    for (const [p, val] of flattenCardStrings(cards)) {
      scanPrivacyAndHype(val, `小红书卡片(${p})`, customBlocklist, issues);
    }
  }

  if (extraPlatforms && typeof extraPlatforms === "object") {
    for (const [pid, payload] of Object.entries(extraPlatforms)) {
      if (["weixin", "wechat", "zhihu", "xiaohongshu", "xhs"].includes(pid)) continue;
      if (activeSet && !activeSet.has(pid.toLowerCase())) continue;
      const text =
        typeof payload === "string"
          ? payload
          : `${payload?.title || ""}\n${payload?.markdown || payload?.body || payload?.content || ""}`;
      scanPrivacyAndHype(text, `扩展平台(${pid})`, customBlocklist, issues);
    }
  }

  // 2. WeChat constraints
  if (checkWechat && (wechatMd.trim() || String(wechatHtml || "").trim())) {
    const extLinks = Array.from(wechatMd.matchAll(WECHAT_EXT_LINK_RE));
    if (extLinks.length) {
      issues.push({
        level: "ERROR",
        scope: "微信公众号",
        message: `正文包含 ${extLinks.length} 处不可点击外链（例如 ${extLinks[0][0]}），请改为文末纯文本地址`,
      });
    }
    if (wechatHtml && String(wechatHtml).trim()) {
      const htmlLinks = Array.from(String(wechatHtml).matchAll(/<a\s+[^>]*href=["'](https?:\/\/[^"']+)["']/gi))
        .map((m) => m[1])
        .filter((href) => !/mp\.weixin\.qq\.com|weixin\.qq\.com/i.test(href));
      if (htmlLinks.length) {
        issues.push({
          level: "ERROR",
          scope: "微信公众号(自定义HTML)",
          message: `自定义 HTML 包含 ${htmlLinks.length} 处非微信域名外链（例如 ${htmlLinks[0]}），微信后台会拦截或失效`,
        });
      }
    }
    const wWords = countReadableWords(wechatMd);
    if (wWords > 2800) {
      issues.push({
        level: "WARN",
        scope: "微信公众号",
        message: `正文约 ${wWords} 字，偏长可能影响手机端完读率（建议 1500–2300 字）`,
      });
    }
  }

  // 3. Xiaohongshu strict red lines
  const trimmedTitle = String(xhsTitle || "").trim();
  if (checkXhs) {
    if (trimmedTitle.length > 20) {
      issues.push({
        level: "ERROR",
        scope: "小红书标题",
        message: `标题超长（${trimmedTitle.length}/20 字，平台硬上限 20 字）`,
      });
    }

    const xhsChecks = [
      ["小红书标题", trimmedTitle],
      ["小红书正文", `${xhsBody}\n${(xhsTags || []).map((t) => `#${t}`).join(" ")}`],
      ...flattenCardStrings(cards).map(([p, v]) => [`小红书卡片(${p})`, v]),
    ];

    for (const [scope, val] of xhsChecks) {
      if (!val) continue;
      const urlMatch = val.match(XHS_URL_RE);
      if (urlMatch) {
        issues.push({
          level: "ERROR",
          scope,
          message: `小红书严禁出现网址或域名：「${urlMatch[0]}」`,
        });
      }
      const lower = val.toLowerCase();
      for (const fw of XHS_FORBIDDEN_WORDS) {
        if (lower.includes(fw)) {
          issues.push({
            level: "ERROR",
            scope,
            message: `小红书命中高危站外导流禁词：「${fw}」`,
          });
        }
      }
    }

    if (xhsBody.trim()) {
      const xWords = countReadableWords(xhsBody);
      if (xWords > 650) {
        issues.push({
          level: "WARN",
          scope: "小红书正文",
          message: `正文偏长（约 ${xWords} 字），建议精简至 200–450 字`,
        });
      }
      const inlineTags = xhsBody.match(/#[^\s#]+/g) || [];
      const totalTags = new Set([
        ...inlineTags.map((t) => t.slice(1)),
        ...(xhsTags || []).map((t) => String(t).replace(/^#/, "").trim()).filter(Boolean),
      ]).size;
      if (totalTags < 3) {
        issues.push({
          level: "WARN",
          scope: "小红书标签",
          message: `仅检测到 ${totalTags} 个 #标签，建议补充至 5–8 个精准标签`,
        });
      }
    }
  }

  const errors = issues.filter((i) => i.level === "ERROR");
  const warns = issues.filter((i) => i.level === "WARN");
  return {
    passed: errors.length === 0,
    errorCount: errors.length,
    warnCount: warns.length,
    issues,
    stats: {
      wechatWords: countReadableWords(wechatMd),
      zhihuWords: countReadableWords(zhihuMd),
      xhsWords: countReadableWords(xhsBody),
      xhsTitleLen: trimmedTitle.length,
    },
  };
}
