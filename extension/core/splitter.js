/**
 * AgentPress Multi-Platform Source Splitter, Prompt Builder & JSON Importer (Pure JS)
 *
 * Powers the "One Source -> Multi-Platform Adaptation" (一源多端) entry workflow:
 * 1. `splitSourceByRules()` — 0.1s local deterministic Markdown -> multi-platform adaptation
 *    (zero LLM calls, zero external dependencies, compliance-safe by default).
 * 2. `buildAdaptationPrompt()` — generates a self-contained prompt embedding AgentPress tool
 *    usage (both Studio JSON import & local Harness MCP), extensible platform constraints,
 *    and the exact JSON schema ready for any web LLM or local AI agent.
 * 3. `buildHarnessPrompt()` — concise MCP-first prompt for Codex / Gemini / WorkBuddy /
 *    Antigravity / Cursor / Claude Code connected to AgentPress Bridge.
 * 4. `parseImportedBundle()` — tolerantly parses raw or fenced JSON from any LLM back into
 *    Studio's extensible draft schema.
 */

import { getPlatform, listPlatforms, normalizeTargetPlatforms } from "./platforms.js";

const XHS_REPLACE_MAP = [
  [/微信公众号/gi, "长文订阅平台"],
  [/微信号/gi, "站内账号"],
  [/公众号/gi, "长文平台"],
  [/公号/gi, "长文平台"],
  [/微信/gi, "主流长文平台"],
  [/v信/gi, "站外账号"],
  [/\bvx\b/gi, ""],
  [/私信领/gi, "评论区交流"],
  [/私信发/gi, "评论区交流"],
  [/主页领/gi, "项目页查看"],
  [/关注同名/gi, "持续关注"],
  [/二维码/gi, "入口"],
  [/扫码/gi, "确认"],
  [/加我/gi, "交流"],
];

const MD_LINK_RE = /(?<!!)\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
const BARE_URL_RE = /(https?:\/\/[^\s)>"'`]+|www\.[^\s)>"'`]+)/gi;
const DOMAIN_RE = /\b[\w-]+\.(?:com|cn|org|io|dev|net|ai|me)\b/gi;

export function stripMarkdownInline(text) {
  return String(text || "")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(MD_LINK_RE, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/^#+\s*/gm, "")
    .replace(/^>\s*/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function sanitizeXhsText(text) {
  let out = String(text || "");
  out = out.replace(/!\[[^\]]*\]\([^)]+\)/g, "");
  out = out.replace(MD_LINK_RE, "$1");
  out = out.replace(BARE_URL_RE, "");
  out = out.replace(DOMAIN_RE, "");
  for (const [pattern, replacement] of XHS_REPLACE_MAP) {
    out = out.replace(pattern, replacement);
  }
  return out.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

function truncateClean(text, maxLen) {
  const s = String(text || "").trim();
  if (s.length <= maxLen) return s;
  return s.slice(0, maxLen).replace(/[，。、；：,.;:！!？?（(\-—\s]+$/, "").trim();
}

function parseSourceMarkdown(sourceMd) {
  const raw = String(sourceMd || "").replace(/\r\n/g, "\n").trim();
  const lines = raw.split("\n");

  let title = "";
  let bodyStartIdx = 0;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    const h1 = trimmed.match(/^#\s+(.+)$/);
    if (h1) {
      title = stripMarkdownInline(h1[1]);
      bodyStartIdx = i + 1;
    } else {
      title = truncateClean(stripMarkdownInline(trimmed), 36);
      bodyStartIdx = i;
    }
    break;
  }

  const bodyLines = lines.slice(bodyStartIdx);
  const bodyWithoutH1 = bodyLines.join("\n").trim();

  // Extract deduplicated external links
  const links = [];
  const seenUrls = new Set();
  for (const m of raw.matchAll(MD_LINK_RE)) {
    const label = m[1].trim();
    const url = m[2].trim();
    if (!seenUrls.has(url)) {
      seenUrls.add(url);
      links.push({ label, url });
    }
  }
  for (const m of raw.matchAll(/(https?:\/\/[^\s)>"'`]+)/g)) {
    const url = m[1].replace(/[.,;，。！？]+$/, "");
    if (!seenUrls.has(url)) {
      seenUrls.add(url);
      links.push({ label: url.includes("github.com") ? "开源项目仓库" : "参考链接", url });
    }
  }

  // Split intro + ## sections
  const introLines = [];
  const sections = [];
  let current = null;
  let inCode = false;

  for (const line of bodyLines) {
    if (line.trim().startsWith("```")) inCode = !inCode;
    const h2 = !inCode ? line.match(/^##\s+(.+)$/) : null;
    if (h2) {
      if (current) sections.push(current);
      current = { title: stripMarkdownInline(h2[1]), lines: [] };
    } else if (current) {
      current.lines.push(line);
    } else {
      introLines.push(line);
    }
  }
  if (current) sections.push(current);

  const enrichedSections = sections.map((sec) => {
    const text = sec.lines.join("\n").trim();
    const bullets = [];
    const codeBlocks = [];
    const tableRows = [];

    let codeBuf = null;
    for (const l of sec.lines) {
      const trimmed = l.trim();
      if (trimmed.startsWith("```")) {
        if (codeBuf) {
          codeBlocks.push({ lang: codeBuf.lang, code: codeBuf.lines.join("\n").trim() });
          codeBuf = null;
        } else {
          codeBuf = { lang: trimmed.slice(3).trim() || "bash", lines: [] };
        }
        continue;
      }
      if (codeBuf) {
        codeBuf.lines.push(l);
        continue;
      }
      const bm = trimmed.match(/^(?:[-*+]|\d+\.)\s+(.+)$/);
      if (bm) {
        bullets.push(stripMarkdownInline(bm[1]));
        continue;
      }
      if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
        const cells = trimmed
          .slice(1, -1)
          .split("|")
          .map((c) => stripMarkdownInline(c));
        const isSep = cells.every((c) => /^:?-{2,}:?$/.test(c));
        if (!isSep && cells.length >= 2) tableRows.push(cells);
      }
    }

    const plainParagraphs = text
      .replace(/```[\s\S]*?```/g, "")
      .split(/\n{2,}/)
      .map((p) => stripMarkdownInline(p))
      .filter((p) => p && !p.startsWith("|"));

    return {
      title: sec.title,
      text,
      bullets,
      codeBlocks,
      tableRows,
      plainParagraphs,
    };
  });

  const introPlain = introLines
    .join("\n")
    .split(/\n{2,}/)
    .map((p) => stripMarkdownInline(p))
    .filter(Boolean);

  return {
    title: title || "未命名技术文章",
    bodyWithoutH1,
    introPlain,
    sections: enrichedSections,
    links,
  };
}

function inferTopics(rawText, sections) {
  const candidates = [
    ["AI", "人工智能"],
    ["大模型", "人工智能"],
    ["LLM", "人工智能"],
    ["MCP", "MCP"],
    ["Agent", "AIAgent"],
    ["开源", "开源项目"],
    ["GitHub", "开源项目"],
    ["独立开发", "独立开发"],
    ["效率", "效率工具"],
    ["工作流", "效率工具"],
    ["Chrome", "浏览器插件"],
    ["插件", "效率工具"],
    ["扩展", "浏览器插件"],
    ["Obsidian", "Obsidian"],
    ["自媒体", "自媒体运营"],
    ["程序员", "程序员"],
    ["架构", "软件架构"],
    ["Go", "Go语言"],
    ["Python", "Python"],
  ];
  const lower = String(rawText || "").toLowerCase();
  const picked = [];
  for (const [needle, tag] of candidates) {
    if (lower.includes(needle.toLowerCase()) && !picked.includes(tag)) {
      picked.push(tag);
    }
    if (picked.length >= 6) break;
  }
  for (const fallback of ["AI工具", "效率工具", "独立开发", "开源项目", "程序员"]) {
    if (picked.length >= 5) break;
    if (!picked.includes(fallback)) picked.push(fallback);
  }
  return picked.slice(0, 6);
}

function buildCoverTitleMarkup(rawTitle) {
  const clean = sanitizeXhsText(rawTitle).replace(/[（(][^）)]*[）)]/g, "").trim() || "多平台创作工作台";
  // Split only on real clause punctuation — never split numeric ratios like 1:1 / 16:9 or hyphenated tokens like GPL-3.0
  const parts = clean
    .split(/[：，,｜|—]|(?<!\d):(?!\d)|(?<![A-Za-z0-9])-(?![A-Za-z0-9])/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${truncateClean(parts[0], 16)}<br><hl>${truncateClean(parts[1], 16)}</hl>`;
  }
  if (clean.length > 14) {
    const target = Math.ceil(clean.length / 2);
    // Prefer splitting on a space near the midpoint; avoid cutting inside ASCII words or numeric ratios like 1:1
    let splitAt = target;
    let bestDist = 999;
    for (let i = Math.max(4, target - 6); i <= Math.min(clean.length - 4, target + 6); i++) {
      if (clean[i] === " ") {
        const dist = Math.abs(i - target);
        if (dist < bestDist) {
          bestDist = dist;
          splitAt = i;
        }
      }
    }
    if (bestDist === 999) {
      while (splitAt < clean.length - 2 && /[A-Za-z0-9:.]/.test(clean[splitAt]) && /[A-Za-z0-9:.]/.test(clean[splitAt - 1])) {
        splitAt++;
      }
    }
    const line1 = clean.slice(0, splitAt).trim();
    const line2 = clean.slice(splitAt).trim();
    return `${truncateClean(line1, 18)}<br><hl>${truncateClean(line2, 18)}</hl>`;
  }
  return `<hl>${clean}</hl>`;
}

function buildWechatFromParsed(parsed, brand = {}) {
  let md = parsed.bodyWithoutH1 || parsed.title;
  // Convert inline markdown external links to plain labels (body must not contain clickable links)
  md = md.replace(MD_LINK_RE, "$1");

  if (parsed.links.length) {
    const refLines = parsed.links.map((l) => `- ${l.label}：\`${l.url}\``).join("\n");
    if (!md.includes("参考地址")) {
      md += `\n\n---\n\n**参考地址（纯文本，可复制浏览器打开）**\n\n${refLines}`;
    }
  }

  const brandName = brand.brand_name || "AgentPress";
  const keyword = brand.default_keyword || brandName;
  if (!md.includes("回复")) {
    md += `\n\n> 我是 **${brandName}**，${brand.tagline || "分享 AI 技术与效率工作流。"}\n> 本文涉及的开源仓库或资料地址，在后台回复 **\`${keyword}\`** 即可直接获取。`;
  }

  const lead = parsed.introPlain[0] || parsed.title;
  return {
    title: truncateClean(parsed.title, 64),
    author: brandName,
    digest: truncateClean(lead, 54),
    collection: brand.default_collection || "AI 实战",
    original: true,
    openComment: true,
    sourceUrl: "",
    markdown: md.trim(),
  };
}

function buildZhihuFromParsed(parsed, brand = {}, topics = []) {
  let md = parsed.bodyWithoutH1 || parsed.title;
  const repoLink = parsed.links.find((l) => l.url.includes("github.com"));
  if (repoLink && !md.includes("欢迎 Star")) {
    md += `\n\n---\n\n> 项目开源地址：[${repoLink.url}](${repoLink.url})，欢迎 Star 或提 Issue 交流。`;
  }
  return {
    title: truncateClean(parsed.title, 100),
    column: "",
    disclaimer: "",
    topics: topics.slice(0, 3),
    markdown: md.trim(),
  };
}

function buildXhsFromParsed(parsed, brand = {}, topics = []) {
  const safeTitle = truncateClean(
    sanitizeXhsText(parsed.title).replace(/[（(][^）)]*[）)]/g, "").trim() || "多平台高效创作工作流",
    20
  );
  const safeLead = truncateClean(sanitizeXhsText(parsed.introPlain[0] || parsed.title), 90);

  const takeaways = [];
  for (const sec of parsed.sections) {
    const firstLine = sec.bullets[0] || sec.plainParagraphs[0] || "";
    const item = sanitizeXhsText(firstLine ? `${sec.title}：${truncateClean(firstLine, 42)}` : sec.title);
    if (item) takeaways.push(item);
    if (takeaways.length >= 4) break;
  }
  if (!takeaways.length) {
    takeaways.push("一份源稿一次梳理核心观点，按平台特性差异化输出");
    takeaways.push("本地 1:1 实时预览排版与配图，确认无误再填入草稿箱");
    takeaways.push("发前自动拦截红线词与隐私词，减少返工与误发风险");
  }

  const question = "你平时做内容整理和多平台分发时，最耗时间的是哪一步？评论区聊聊";
  const body = sanitizeXhsText(
    `${safeLead}\n\n${takeaways.map((t, i) => `${i + 1}. ${t}`).join("\n")}\n\n${question}`
  );

  // Build 4-6 structured 3:4 cards
  const cards = [];
  const pills = topics.slice(0, 3).map((t) => sanitizeXhsText(t)).filter(Boolean);
  cards.push({
    type: "cover",
    eyebrow: sanitizeXhsText(brand.kicker_default || "AGENTPRESS · WORKFLOW"),
    title: buildCoverTitleMarkup(parsed.title),
    subtitle: truncateClean(safeLead, 44),
    pills: pills.length ? pills : ["一源多端", "本地预览", "零依赖出图"],
    metrics: [
      { value: "1 份", label: "唯一源稿" },
      { value: "1:1", label: "本地终审预览" },
      { value: "100%", label: "仅存草稿可控" },
    ],
  });

  let middleCount = 0;
  for (const sec of parsed.sections) {
    if (middleCount >= 3) break;
    const secTitle = sanitizeXhsText(sec.title);
    const secLead = truncateClean(sanitizeXhsText(sec.plainParagraphs[0] || "核心要点拆解"), 36);

    if (sec.tableRows.length >= 3 && sec.tableRows[0].length >= 3) {
      const header = sec.tableRows[0];
      const rows = sec.tableRows.slice(1, 4);
      cards.push({
        type: "compare",
        title: `<hl>${truncateClean(secTitle, 16)}</hl>`,
        lead: secLead,
        old_label: truncateClean(sanitizeXhsText(header[1] || "传统方案"), 14),
        old_items: rows.map((r) => truncateClean(sanitizeXhsText(`${r[0]}：${r[1]}`), 34)),
        new_label: truncateClean(sanitizeXhsText(header[2] || "新方案"), 14),
        new_items: rows.map((r) => truncateClean(sanitizeXhsText(`${r[0]}：${r[2]}`), 34)),
      });
      middleCount++;
      continue;
    }

    if (sec.codeBlocks.length > 0) {
      const cb = sec.codeBlocks[0];
      cards.push({
        type: "code",
        title: `<hl>${truncateClean(secTitle, 16)}</hl>`,
        lead: secLead,
        terminal_title: `Terminal — ${cb.lang || "workflow"}`,
        code: sanitizeXhsText(cb.code).split("\n").slice(0, 8).join("\n"),
        notes: [
          { title: "本地可控", desc: "纯本地运行，数据与登录态留在自己设备" },
          { title: "人工终审", desc: "确认效果后再填入草稿箱，绝不盲目自动发" },
        ],
      });
      middleCount++;
      continue;
    }

    const bulletItems = (sec.bullets.length ? sec.bullets : sec.plainParagraphs)
      .slice(0, 4)
      .map((rawItem, idx) => {
        const clean = sanitizeXhsText(rawItem);
        const colonIdx = clean.search(/[：:]/);
        if (colonIdx > 0 && colonIdx <= 14) {
          return {
            num: String(idx + 1).padStart(2, "0"),
            title: clean.slice(0, colonIdx).trim(),
            desc: truncateClean(clean.slice(colonIdx + 1).trim(), 48),
          };
        }
        return {
          num: String(idx + 1).padStart(2, "0"),
          title: truncateClean(clean, 14),
          desc: truncateClean(clean, 48),
        };
      })
      .filter((x) => x.title);

    if (bulletItems.length) {
      cards.push({
        type: "bullets",
        title: `<hl>${truncateClean(secTitle, 16)}</hl>`,
        lead: secLead,
        items: bulletItems,
      });
      middleCount++;
    }
  }

  if (middleCount === 0) {
    cards.push({
      type: "bullets",
      title: "核心要点<hl>速览</hl>",
      lead: "从源稿提炼的关键实践",
      items: takeaways.slice(0, 3).map((t, i) => ({
        num: String(i + 1).padStart(2, "0"),
        title: truncateClean(t, 12),
        desc: truncateClean(t, 44),
      })),
    });
  }

  cards.push({
    type: "ending",
    title: "写在最后：<hl>把时间留给思考</hl>",
    summary: takeaways.slice(0, 3).map((t) => truncateClean(t, 38)),
    question,
  });

  return {
    title: safeTitle,
    body,
    tags: topics.map((t) => sanitizeXhsText(t).replace(/^#/, "")).filter(Boolean).slice(0, 6),
    collection: "",
    original: true,
    contentDeclaration: "",
    location: "",
    activity: "",
    allowCopy: true,
    mode: "fill_only",
    cards,
  };
}

export function splitSourceByRules(
  sourceMd,
  { targetPlatforms = null, brand = {}, themeId = "cyber-dark" } = {}
) {
  const targets = normalizeTargetPlatforms(targetPlatforms);
  const parsed = parseSourceMarkdown(sourceMd);
  const topics = inferTopics(sourceMd, parsed.sections);
  const lead = parsed.introPlain[0] || parsed.title;

  return {
    sourceMarkdown: String(sourceMd || ""),
    targetPlatforms: targets,
    themeId,
    cover: {
      badge: brand.kicker_default || "AGENTPRESS · WORKFLOW",
      title: buildCoverTitleMarkup(parsed.title),
      subtitle: truncateClean(sanitizeXhsText(lead), 34),
      footer_tag: brand.short_sub || "多平台开源创作工作台",
    },
    wechat: buildWechatFromParsed(parsed, brand),
    zhihu: buildZhihuFromParsed(parsed, brand, topics),
    xhs: buildXhsFromParsed(parsed, brand, topics),
    platforms: {},
  };
}

/**
 * Generates a self-contained multi-platform adaptation prompt that explicitly embeds:
 * 1. Complete AgentPress tool positioning & end-to-end workflow (Studio + MCP Harness)
 * 2. Extensible target platform specifications (zero hardcoded 3-platform jargon)
 * 3. Writing tone, privacy & safety iron rules
 * 4. Strict importable JSON schema (compatible with both Studio JSON import & MCP `press_open_studio`)
 * 5. The user's source Markdown
 */
export function buildAdaptationPrompt(sourceMd, { targetPlatforms = null, brand = {} } = {}) {
  const targets = normalizeTargetPlatforms(targetPlatforms);
  const allMetas = listPlatforms();
  const targetBlocks = targets
    .map((pid, idx) => {
      const meta = getPlatform(pid);
      if (meta) {
        const rules = (meta.promptRules || []).map((r) => `   - ${r}`).join("\n");
        return `${idx + 1}. **${meta.name}**（平台 ID: \`${meta.id}\`，JSON 键: \`${meta.draftKey}\`）\n${rules}`;
      }
      return `${idx + 1}. **扩展平台 \`${pid}\`**（输出到 JSON 的 \`platforms["${pid}"]\` 字段，含 \`title\`、\`markdown\`、\`tags\`，严格遵守通用隐私与合规红线）`;
    })
    .join("\n\n");

  const brandName = brand.brand_name || "AgentPress";
  const kicker = brand.kicker_default || "AGENTPRESS · WORKFLOW";
  const srcText = String(sourceMd || "").trim() || "（请在此粘贴你的唯一源稿 Markdown）";

  // Dynamically construct JSON output schema containing ONLY the selected targetPlatforms
  const schemaObj = {
    themeId: "cyber-dark",
    targetPlatforms: targets,
    cover: {
      badge: kicker,
      title: "封面主标题（支持 <hl>高亮词</hl> 与 <br> 手动换行）",
      subtitle: "一句话钩子副标题（18–32 字）",
      footer_tag: "短定位标签",
    },
  };

  const extraPlatformSchemas = {};
  for (const pid of targets) {
    if (pid === "weixin") {
      schemaObj.wechat = {
        title: "公众号标题（≤64 字）",
        author: brandName,
        digest: "微信转发卡片摘要（≤54 字）",
        collection: "AI 实战",
        original: true,
        openComment: true,
        sourceUrl: "",
        markdown:
          "公众号完整 Markdown 正文（不含一级标题，正文零可点击外链，文末纯文本参考地址 + 引导后台回复关键词）",
      };
    } else if (pid === "zhihu") {
      schemaObj.zhihu = {
        title: "知乎专栏标题（≤100 字，理性克制高信息密度）",
        column: "",
        disclaimer: "",
        topics: ["话题1", "话题2", "话题3"],
        markdown: "知乎完整 Markdown 正文（保留可点击外链，强化方案对比与工程权衡）",
      };
    } else if (pid === "xiaohongshu") {
      schemaObj.xhs = {
        title: "严格不超过20字的标题",
        body: "200–450 字纯净正文（零网址、零站外导流禁词、不重复标题、结尾抛 1 个互动提问）",
        tags: ["AI工具", "效率工具", "独立开发", "开源项目", "程序员"],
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
            eyebrow: kicker,
            title: "首图大标题<hl>高亮</hl>",
            subtitle: "一句话痛点钩子",
            pills: ["标签1", "标签2", "标签3"],
            metrics: [
              { value: "核心数字1", label: "指标说明1" },
              { value: "核心数字2", label: "指标说明2" },
              { value: "核心数字3", label: "指标说明3" },
            ],
          },
          {
            type: "compare",
            title: "旧痛点 vs <hl>新解法</hl>",
            lead: "一句话导语",
            old_label: "传统做法",
            old_items: ["痛点1", "痛点2", "痛点3"],
            new_label: "新方案",
            new_items: ["亮点1", "亮点2", "亮点3"],
          },
          {
            type: "bullets",
            title: "核心要点拆解",
            lead: "一句话导语",
            items: [
              { num: "01", title: "要点1", desc: "简洁说明" },
              { num: "02", title: "要点2", desc: "简洁说明" },
              { num: "03", title: "要点3", desc: "简洁说明" },
            ],
            callout: "可选底部金句",
          },
          {
            type: "code",
            title: "关键命令 / 配置示例",
            lead: "一句话说明（纯科普或随笔可省去此卡）",
            terminal_title: "Terminal",
            code: "# 简洁无网址示例命令",
            notes: [
              { title: "亮点1", desc: "简短说明" },
              { title: "亮点2", desc: "简短说明" },
            ],
          },
          {
            type: "ending",
            title: "写在最后",
            summary: ["总结1", "总结2", "自然提及项目名（严禁网址）"],
            question: "抛一个真诚问题引发评论区交流",
          },
        ],
      };
    } else {
      const meta = getPlatform(pid);
      extraPlatformSchemas[pid] = {
        title: `${meta?.name || pid} 标题`,
        markdown: `${meta?.name || pid} 正文 Markdown`,
        tags: ["标签1", "标签2", "标签3"],
      };
    }
  }

  if (Object.keys(extraPlatformSchemas).length > 0) {
    schemaObj.platforms = extraPlatformSchemas;
  }

  const draftToolsHint = targets
    .map((pid) => getPlatform(pid)?.mcpTool || `${pid}_save_draft`)
    .map((t) => `\`${t}\``)
    .join(" / ");

  return `你现在是 **AgentPress** 多平台内容适配助手。请基于下方【唯一源稿】，按照「一源多端」原则仅针对本次勾选的 ${targets.length} 个目标平台生成差异化版本，并输出一份可直接被 AgentPress 解析的标准 JSON。

---

## 一、AgentPress 工具定位与完整用法

**AgentPress** 是纯本地运行、GPL-3.0 开源的多平台创作 1:1 终审台与草稿助手（Chrome MV3 扩展 + 可选 7MB 单文件 Go MCP 桥），当前内置 ${allMetas.map((m) => m.name).join("、")}，底层采用可扩展平台注册架构以兼容后续更多平台。

本结果支持以下两种使用方式（共用同一套 JSON 协议）：
1. **网页 AI + Studio 独立模式（零环境）**：将你生成的 \`\`\`json 代码块直接粘贴进 AgentPress Studio「源稿与导入」页签的 JSON 导入框 → 一键生成三风格对比图（赛博暗黑 / 极简苹果白 / 暖调杂志风）与各平台 1:1 仿真预览 → 人工确认后一键填入草稿箱。
2. **本地 Harness / AI 客户端 MCP 模式**（如 Codex / Gemini CLI / WorkBuddy / Antigravity / Cursor / Claude Code）：若你当前已连接 \`http://127.0.0.1:9533/mcp\`，请按顺序执行：
   - ① 调用 \`press_status\` 与 \`press_list_options\` 查看已注册平台、登录态及后台真实合集/专栏/活动；
   - ② 按下方规范将源稿适配为本次勾选的 ${targets.length} 个目标平台内容；
   - ③ 调用 \`press_check_compliance\` 执行红线与本地隐私词表质检（必须 0 错误）；
   - ④ 调用 \`press_open_studio\` 将下方同一份 JSON 推入浏览器 1:1 终审台，请作者视觉验收并挑定风格；
   - ⑤ **获得作者明确确认后**，优先调用 \`press_sync_studio_draft\`（直接用浏览器 Canvas 导出封面与 3:4 卡片并填入所选平台草稿箱）；或先调 \`press_get_studio_draft\` 读取微调终稿，再按需传本地图片调用单平台工具（${draftToolsHint}）。**物理不含自动发布，严禁绕过人工确认。**

---

## 二、本次目标平台与适配规则（仅生成以下 ${targets.length} 个平台：${JSON.stringify(targets)}）

${targetBlocks}

---

## 三、通用写作与合规铁律

- **事实与克制**：严格忠于源稿事实，不编造基准数据或不存在的参数；工程优先、先给结论；**禁用**「震惊」「吊打」「10倍效率」「彻底颠覆」「全网最强」等油腻营销词。
- **一次性讲全**：除非源稿明确要求连载，否则单篇讲透，不擅自加「下篇预告」。
- **隐私脱敏**：严禁输出真实姓名、公司内网地址、本机绝对路径（如 \`C:\\Users\\...\`）或真实 API Token。
- **品牌信息参考**：作者/品牌名 \`${brandName}\`｜角标 \`${kicker}\`。

---

## 四、严格 JSON 输出协议（请只输出一个 \`\`\`json 代码块，不要多生成未勾选的平台）

\`\`\`json
${JSON.stringify(schemaObj, null, 2)}
\`\`\`

---

## 五、唯一源稿（Source Markdown）

${srcText}
`;
}

/**
 * Generates a compact MCP-first instruction prompt tailored for local AI Harness tools
 * (Codex / Gemini CLI / WorkBuddy / Antigravity / Cursor / Claude Code).
 */
export function buildHarnessPrompt(sourceMd, { targetPlatforms = null } = {}) {
  const targets = normalizeTargetPlatforms(targetPlatforms);
  const srcText = String(sourceMd || "").trim() || "（请附上你的源稿内容或源稿文件路径）";
  const ruleNotes = targets
    .map((pid) => {
      if (pid === "weixin") return "微信公众号正文去可点击外链转文末纯文本 + 回复关键词引导";
      if (pid === "zhihu") return "知乎保留可点击外链与深度对比表";
      if (pid === "xiaohongshu") return "小红书标题严格 ≤20 字、零网址、零站外导流禁词，并生成 5–8 张 3:4 卡片结构 JSON（含 showcase 展示卡）";
      const meta = getPlatform(pid);
      return `${meta?.name || pid} 写入 platforms["${pid}"]`;
    })
    .join("；");
  const draftTools = targets
    .map((pid) => `\`${getPlatform(pid)?.mcpTool || `${pid}_save_draft`}\``)
    .join(" / ");

  return `请使用已接入的 **AgentPress MCP**（先按需调 \`press_read_skill\` 读取内置规范，或遵循可选客户端 Skill \`.agents/skills/agentpress/SKILL.md\`）完成本次「一源多端」多平台适配与 1:1 预览准备：

1. 先调用 \`press_status\` 和 \`press_list_options\`，确认当前已注册平台、登录态以及后台真实的合集/专栏/活动选项。
2. 基于下方唯一源稿，仅针对本次勾选的 ${targets.length} 个目标平台 \`${JSON.stringify(targets)}\` 完成差异化改写（${ruleNotes}）。
3. 调用 \`press_check_compliance\`（传入 \`target_platforms: ${JSON.stringify(targets)}\`）完成红线与隐私词表质检，确保 **0 项 ERROR**。
4. 调用 \`press_open_studio\` 将完整多平台 JSON 推入我本机 Chrome 的 AgentPress Studio 1:1 预览台，由我挑选风格并人工终审。
5. **在收到我明确确认前，严禁调用任何草稿箱写入工具（\`press_sync_studio_draft\` / ${draftTools}）；收到确认后优先调用 \`press_sync_studio_draft\` 将 Studio 终稿与高清封面/卡片一键填入所选平台草稿箱（如需使用自定义本地图片文件再分别调用单平台工具）。**

---
【唯一源稿】

${srcText}
`;
}

/**
 * Tolerantly extracts and normalizes an AI-generated JSON bundle into Studio's draft structure.
 */
export function parseImportedBundle(rawText, fallbackDraft = {}) {
  const text = String(rawText || "").trim();
  if (!text) {
    return { ok: false, error: "导入内容为空，请先粘贴 AI 生成的 JSON" };
  }

  const candidates = [];
  const fencedMatches = Array.from(text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi));
  for (const m of fencedMatches) {
    if (m[1]?.trim()) candidates.push(m[1].trim());
  }
  candidates.push(text);
  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    candidates.push(text.slice(firstBrace, lastBrace + 1));
  }

  let parsed = null;
  let lastErr = "";
  for (const cand of candidates) {
    try {
      const obj = JSON.parse(cand);
      if (obj && typeof obj === "object" && !Array.isArray(obj)) {
        parsed = obj;
        break;
      }
    } catch (e) {
      lastErr = String(e?.message || e);
    }
  }

  if (!parsed) {
    return { ok: false, error: `JSON 解析失败：${lastErr || "未检测到合法 JSON 对象"}` };
  }

  // Support both top-level (`wechat`/`zhihu`/`xhs`) and nested extensible `platforms.{weixin,zhihu,xiaohongshu,...}`
  const extraPlatforms = parsed.platforms && typeof parsed.platforms === "object" ? { ...parsed.platforms } : {};
  const wcIn = parsed.wechat || extraPlatforms.weixin || extraPlatforms.wechat || {};
  const zhIn = parsed.zhihu || extraPlatforms.zhihu || {};
  const xhsIn = parsed.xhs || extraPlatforms.xiaohongshu || extraPlatforms.xhs || {};
  const coverIn = parsed.cover || parsed.covers || {};
  const customThemeIn =
    parsed.customTheme && typeof parsed.customTheme === "object"
      ? parsed.customTheme
      : parsed.custom_theme && typeof parsed.custom_theme === "object"
        ? parsed.custom_theme
        : fallbackDraft.customTheme || null;

  const hasValidThemeId = ["cyber-dark", "apple-light", "warm-editorial", "custom"].includes(parsed.themeId);
  const resolvedThemeId = hasValidThemeId
    ? parsed.themeId
    : customThemeIn
      ? "custom"
      : fallbackDraft.themeId || "cyber-dark";

  const rawSourceMd =
    typeof parsed.sourceMarkdown === "string"
      ? parsed.sourceMarkdown
      : typeof parsed.source_markdown === "string"
        ? parsed.source_markdown
        : "";

  const normalizedWc = {
    ...wcIn,
    ...(wcIn.content_markdown !== undefined && wcIn.markdown === undefined ? { markdown: String(wcIn.content_markdown) } : {}),
    ...(wcIn.content !== undefined && wcIn.markdown === undefined && wcIn.content_markdown === undefined ? { markdown: String(wcIn.content) } : {}),
    ...(wcIn.source_url !== undefined && wcIn.sourceUrl === undefined ? { sourceUrl: wcIn.source_url } : {}),
    ...(wcIn.can_reward !== undefined && wcIn.canReward === undefined ? { canReward: Boolean(wcIn.can_reward) } : {}),
    ...(wcIn.open_comment !== undefined && wcIn.openComment === undefined ? { openComment: Boolean(wcIn.open_comment) } : {}),
    ...(wcIn.only_fans_comment !== undefined && wcIn.onlyFansComment === undefined ? { onlyFansComment: Boolean(wcIn.only_fans_comment) } : {}),
    ...(wcIn.claim_source_type !== undefined && wcIn.claimSourceType === undefined ? { claimSourceType: String(wcIn.claim_source_type) } : {}),
    ...(wcIn.platform_recommend !== undefined && wcIn.platformRecommend === undefined ? { platformRecommend: Boolean(wcIn.platform_recommend) } : {}),
  };

  const normalizedZh = {
    ...zhIn,
    ...(zhIn.content_markdown !== undefined && zhIn.markdown === undefined ? { markdown: String(zhIn.content_markdown) } : {}),
    ...(zhIn.content !== undefined && zhIn.markdown === undefined && zhIn.content_markdown === undefined ? { markdown: String(zhIn.content) } : {}),
    ...(zhIn.disclaimer_type !== undefined && zhIn.disclaimer === undefined ? { disclaimer: String(zhIn.disclaimer_type) } : {}),
    ...(zhIn.comment_permission !== undefined && zhIn.commentPermission === undefined ? { commentPermission: String(zhIn.comment_permission) } : {}),
    ...(zhIn.question_url !== undefined && zhIn.questionUrl === undefined ? { questionUrl: String(zhIn.question_url) } : {}),
    ...(zhIn.schedule_time !== undefined && zhIn.scheduleTime === undefined ? { scheduleTime: String(zhIn.schedule_time) } : {}),
  };

  const normalizedXhs = {
    ...xhsIn,
    ...(xhsIn.content !== undefined && xhsIn.body === undefined ? { body: String(xhsIn.content) } : {}),
    ...(xhsIn.content_declaration !== undefined && xhsIn.contentDeclaration === undefined ? { contentDeclaration: String(xhsIn.content_declaration) } : {}),
    ...(xhsIn.allow_copy !== undefined && xhsIn.allowCopy === undefined ? { allowCopy: Boolean(xhsIn.allow_copy) } : {}),
    ...(xhsIn.schedule_time !== undefined && xhsIn.scheduleTime === undefined ? { scheduleTime: String(xhsIn.schedule_time) } : {}),
  };

  const merged = {
    ...fallbackDraft,
    sourceMarkdown: rawSourceMd.trim() ? rawSourceMd : fallbackDraft.sourceMarkdown || "",
    targetPlatforms: normalizeTargetPlatforms(
      parsed.targetPlatforms || parsed.target_platforms || fallbackDraft.targetPlatforms
    ),
    themeId: resolvedThemeId,
    customTheme: customThemeIn,
    cover: {
      ...(fallbackDraft.cover || {}),
      ...coverIn,
      wechatImage: coverIn.wechatImage ?? coverIn.wechat_image ?? fallbackDraft.cover?.wechatImage ?? null,
      zhihuImage: coverIn.zhihuImage ?? coverIn.zhihu_image ?? fallbackDraft.cover?.zhihuImage ?? null,
    },
    wechat: {
      ...(fallbackDraft.wechat || {}),
      ...normalizedWc,
      content_html:
        typeof wcIn.content_html === "string"
          ? wcIn.content_html
          : typeof wcIn.contentHtml === "string"
            ? wcIn.contentHtml
            : normalizedWc.markdown
              ? ""
              : fallbackDraft.wechat?.content_html || "",
    },
    zhihu: { ...(fallbackDraft.zhihu || {}), ...normalizedZh },
    xhs: {
      ...(fallbackDraft.xhs || {}),
      ...normalizedXhs,
      cards: Array.isArray(xhsIn.cards) ? xhsIn.cards : fallbackDraft.xhs?.cards || [],
      tags: Array.isArray(xhsIn.tags) ? xhsIn.tags : fallbackDraft.xhs?.tags || [],
      customImages: Array.isArray(xhsIn.customImages)
        ? xhsIn.customImages
        : Array.isArray(xhsIn.custom_images)
          ? xhsIn.custom_images
          : Array.isArray(xhsIn.cards) && xhsIn.cards.length
            ? []
            : fallbackDraft.xhs?.customImages || [],
    },
    assets:
      parsed.assets && typeof parsed.assets === "object" && !Array.isArray(parsed.assets)
        ? { ...parsed.assets }
        : fallbackDraft.assets && typeof fallbackDraft.assets === "object"
          ? { ...fallbackDraft.assets }
          : {},
    platforms: { ...(fallbackDraft.platforms || {}), ...extraPlatforms },
  };

  // Normalize Zhihu topics array (Zhihu hard limit: max 3 topics per article) & strip legacy placeholder column
  if (typeof merged.zhihu.topics === "string") {
    merged.zhihu.topics = merged.zhihu.topics
      .split(/[,，、\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3);
  } else if (Array.isArray(merged.zhihu.topics)) {
    merged.zhihu.topics = merged.zhihu.topics
      .map((s) => String(s || "").trim())
      .filter(Boolean)
      .slice(0, 3);
  } else {
    merged.zhihu.topics = [];
  }
  if (merged.zhihu.column === "技术笔记") {
    merged.zhihu.column = "";
  }

  const importedParts = [];
  if (wcIn && (normalizedWc.title || normalizedWc.markdown || wcIn.content_html || wcIn.contentHtml)) {
    importedParts.push(merged.wechat.content_html ? "微信公众号(自定义HTML)" : "微信公众号");
  }
  if (zhIn && (normalizedZh.title || normalizedZh.markdown)) importedParts.push("知乎专栏");
  if (
    xhsIn &&
    (normalizedXhs.title ||
      normalizedXhs.body ||
      (xhsIn.cards && xhsIn.cards.length) ||
      (merged.xhs.customImages && merged.xhs.customImages.length))
  ) {
    importedParts.push(
      merged.xhs.customImages?.length
        ? `小红书（${merged.xhs.customImages.length} 张自定义图片）`
        : `小红书（${merged.xhs.cards.length} 张卡片）`
    );
  }
  if (customThemeIn) importedParts.push(`自定义风格:${customThemeIn.name || "custom"}`);
  for (const k of Object.keys(extraPlatforms)) {
    if (!["weixin", "wechat", "zhihu", "xiaohongshu", "xhs"].includes(k)) {
      importedParts.push(`扩展平台:${k}`);
    }
  }

  if (!importedParts.length) {
    return {
      ok: false,
      error: "JSON 解析成功，但未发现 wechat / zhihu / xhs 或 platforms 字段，请确认使用 AgentPress 提示词生成的结构。",
    };
  }

  return {
    ok: true,
    draft: merged,
    summary: `已成功导入：${importedParts.join(" + ")}`,
  };
}
