/**
 * Zero-dependency Markdown compilers for WeChat Official Account (true inline CSS)
 * and Zhihu (semantic HTML with clickable links), theme-aware across all 3 AgentPress styles.
 */

import { getTheme } from "./themes.js";

function escHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function extractTitleAndBody(mdText) {
  const cleaned = String(mdText || "").replace(/<!--[\s\S]*?-->/g, "").trimStart();
  const lines = cleaned.split(/\r?\n/);
  let title = "";
  let bodyLines = lines;
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i].trim();
    if (!s) continue;
    const m = s.match(/^#\s+(.+)$/);
    if (m) {
      title = m[1].trim();
      bodyLines = [...lines.slice(0, i), ...lines.slice(i + 1)];
    }
    break;
  }
  return { title, body: bodyLines.join("\n").trimStart() };
}

function buildWechatStyleMap(themeId, customTheme = null) {
  const w = getTheme(themeId, customTheme).wechat;
  return {
    section:
      'font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif;' +
      `font-size:15px;line-height:1.85;color:${w.text};letter-spacing:0.03em;word-break:normal;overflow-wrap:break-word;`,
    h2:
      `font-size:18px;font-weight:700;color:${w.strong};margin:26px 0 14px;` +
      `padding:5px 10px 5px 12px;border-left:4px solid ${w.accent};background-color:${w.h2Bg};line-height:1.45;`,
    h3: `font-size:16px;font-weight:700;color:${w.h3Color};margin:20px 0 10px;line-height:1.45;`,
    p: `margin:0 0 14px;line-height:1.85;color:${w.text};`,
    strong: `color:${w.strong};font-weight:700;`,
    thStrong: `color:${w.thStrong};font-weight:700;`,
    em: `color:${w.muted};font-style:italic;`,
    blockquote:
      `margin:16px 0;padding:12px 15px;border-left:3px solid ${w.accentBright};` +
      `background-color:${w.quoteBg};color:${w.quoteText};font-size:14px;line-height:1.75;`,
    blockquoteP: `margin:0 0 6px;color:${w.quoteText};font-size:14px;line-height:1.75;`,
    ul: "margin:10px 0 16px;padding-left:22px;",
    ol: "margin:10px 0 16px;padding-left:22px;",
    li: `margin:6px 0;line-height:1.8;color:${w.text};`,
    code:
      `font-family:"Cascadia Mono",Consolas,Menlo,monospace;font-size:13px;color:${w.codeColor};` +
      `background-color:${w.codeBg};border:1px solid ${w.codeBorder};padding:1px 5px;border-radius:4px;`,
    pre:
      `margin:16px 0;padding:14px 16px;background-color:${w.preBg};color:${w.preText};border-radius:8px;` +
      "overflow-x:auto;line-height:1.65;font-size:13px;white-space:pre-wrap;word-break:break-word;",
    preCode:
      `font-family:"Cascadia Mono",Consolas,Menlo,monospace;background:transparent;border:none;padding:0;color:${w.preText};font-size:13px;`,
    tableWrap: "overflow-x:auto;-webkit-overflow-scrolling:touch;margin:16px 0;max-width:100%;",
    table: "width:100%;border-collapse:collapse;margin:0;font-size:13px;line-height:1.6;",
    th:
      `background-color:${w.thBg};color:${w.thText};font-weight:600;text-align:left;` +
      `padding:9px 10px;border:1px solid ${w.thBorder};word-break:normal;overflow-wrap:break-word;`,
    thFirst:
      `background-color:${w.thBg};color:${w.thText};font-weight:600;text-align:left;` +
      `padding:9px 10px;border:1px solid ${w.thBorder};white-space:nowrap;`,
    td:
      `padding:8px 10px;border:1px solid ${w.tdBorder};vertical-align:top;color:${w.text};` +
      "word-break:normal;overflow-wrap:break-word;",
    tdFirst: `padding:8px 10px;border:1px solid ${w.tdBorder};vertical-align:top;color:${w.text};white-space:nowrap;`,
    hr: `border:none;border-top:1px solid ${w.tdBorder};margin:22px 0;`,
    img: "display:block;max-width:100%;margin:16px auto;border-radius:8px;",
  };
}

function renderInline(text, styles, { inlineCss, keepLinks, inTh = false }) {
  const slots = [];
  const stash = (html) => {
    slots.push(html);
    return `@@SLOT${slots.length - 1}@@`;
  };

  let s = String(text || "").replace(/`([^`]+)`/g, (_m, code) =>
    stash(inlineCss ? `<code style="${styles.code}">${escHtml(code)}</code>` : `<code>${escHtml(code)}</code>`)
  );

  if (keepLinks) {
    s = s.replace(/(?<!!)\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, (_m, label, href) =>
      stash(`<a href="${escHtml(href.trim())}" target="_blank" rel="noopener">${escHtml(label)}</a>`)
    );
  }

  s = escHtml(s);

  const strongStyle = inTh ? styles.thStrong : styles.strong;
  if (inlineCss) {
    s = s.replace(/\*\*([^*]+)\*\*/g, `<strong style="${strongStyle}">$1</strong>`);
    s = s.replace(/\*([^*]+)\*/g, `<em style="${styles.em}">$1</em>`);
  } else {
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  }

  for (let i = 0; i < slots.length; i++) {
    s = s.replace(`@@SLOT${i}@@`, slots[i]);
  }
  return s;
}

function preserveCodeSpaces(line) {
  return line
    .replace(/ {2}/g, " &nbsp;")
    .replace(/^ +/, (spaces) => "&nbsp;".repeat(spaces.length));
}

function compileMarkdown(mdBody, { inlineCss, keepLinks, zhihuMode = false, themeId = "cyber-dark", customTheme = null, imageMap = {} }) {
  const styles = inlineCss ? buildWechatStyleMap(themeId, customTheme) : {};
  const st = (k) => (inlineCss && styles[k] ? ` style="${styles[k]}"` : "");
  const lines = String(mdBody || "").split(/\r?\n/);
  const out = [];
  let i = 0;
  const n = lines.length;

  while (i < n) {
    const stripped = lines[i].trim();
    if (!stripped) {
      i++;
      continue;
    }

    // Code block
    if (stripped.startsWith("```")) {
      const langMatch = stripped.slice(3).trim().match(/^([a-zA-Z0-9+#._-]+)/);
      const lang = langMatch ? langMatch[1].toLowerCase() : "";
      const codeLines = [];
      i++;
      while (i < n && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      if (inlineCss) {
        // WeChat MP ProseMirror norm: per-line display:block spans with &nbsp; so spaces & blank lines never collapse
        const spans = codeLines
          .map(
            (ln) =>
              `<span style="display:block;white-space:pre-wrap;min-height:1.6em;">${preserveCodeSpaces(escHtml(ln)) || "&nbsp;"}</span>`
          )
          .join("");
        out.push(`<pre${st("pre")}><code${st("preCode")}>${spans}</code></pre>`);
      } else if (zhihuMode && lang) {
        out.push(`<pre lang="${escHtml(lang)}"><code>${escHtml(codeLines.join("\n"))}</code></pre>`);
      } else {
        out.push(`<pre${st("pre")}><code${st("preCode")}>${escHtml(codeLines.join("\n"))}</code></pre>`);
      }
      continue;
    }

    // HR
    if (/^(-{3,}|\*{3,})$/.test(stripped)) {
      out.push(`<hr${st("hr")} />`);
      i++;
      continue;
    }

    // Headings
    const hm = stripped.match(/^(#{2,3})\s+(.+)$/);
    if (hm) {
      const tag = `h${hm[1].length}`;
      out.push(`<${tag}${st(tag)}>${renderInline(hm[2].trim(), styles, { inlineCss, keepLinks })}</${tag}>`);
      i++;
      continue;
    }

    // Standalone image
    const im = stripped.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (im) {
      const alt = escHtml(im[1]);
      const rawSrc = im[2].trim().split(/\s+/)[0];
      const normSrc = rawSrc.replace(/^\.\//, "");
      const resolvedSrc = imageMap[rawSrc] || imageMap[normSrc] || rawSrc;
      if (zhihuMode) {
        out.push(`<figure><img src="${escHtml(resolvedSrc)}" alt="${alt}" /></figure>`);
      } else {
        out.push(`<p${st("p")}><img${st("img")} src="${escHtml(resolvedSrc)}" alt="${alt}" /></p>`);
      }
      i++;
      continue;
    }

    // Table
    if (stripped.startsWith("|") && i + 1 < n && /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())) {
      const headers = stripped.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      i += 2;
      const rows = [];
      while (i < n && lines[i].trim().startsWith("|")) {
        rows.push(lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
        i++;
      }
      const ths = headers
        .map((h, idx) => `<th${st(idx === 0 ? "thFirst" : "th")}>${renderInline(h, styles, { inlineCss, keepLinks, inTh: true })}</th>`)
        .join("");
      const trs = rows
        .map(
          (r) =>
            "<tr>" +
            r
              .map((c, idx) => `<td${st(idx === 0 ? "tdFirst" : "td")}>${renderInline(c, styles, { inlineCss, keepLinks })}</td>`)
              .join("") +
            "</tr>"
        )
        .join("");
      if (zhihuMode) {
        out.push(
          `<table data-draft-node="block" data-draft-type="table" data-size="normal" data-row-style="normal"><tbody><tr>${ths}</tr>${trs}</tbody></table>`
        );
      } else {
        out.push(`<section${st("tableWrap")}><table${st("table")}><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></section>`);
      }
      continue;
    }

    // Blockquote
    if (stripped.startsWith(">")) {
      const qLines = [];
      while (i < n && lines[i].trim().startsWith(">")) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      const inner = qLines
        .filter(Boolean)
        .map((q) => `<p${st("blockquoteP")}>${renderInline(q, styles, { inlineCss, keepLinks })}</p>`)
        .join("");
      if (zhihuMode) {
        out.push(`<blockquote data-draft-node="block" data-draft-type="blockquote">${inner}</blockquote>`);
      } else {
        out.push(`<blockquote${st("blockquote")}>${inner}</blockquote>`);
      }
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(stripped)) {
      const items = [];
      while (i < n && /^[-*]\s+/.test(lines[i].trim())) {
        const txt = lines[i].trim().replace(/^[-*]\s+/, "");
        items.push(`<li${st("li")}>${renderInline(txt, styles, { inlineCss, keepLinks })}</li>`);
        i++;
      }
      out.push(`<ul${st("ul")}>${items.join("")}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(stripped)) {
      const items = [];
      while (i < n && /^\d+\.\s+/.test(lines[i].trim())) {
        const txt = lines[i].trim().replace(/^\d+\.\s+/, "");
        items.push(`<li${st("li")}>${renderInline(txt, styles, { inlineCss, keepLinks })}</li>`);
        i++;
      }
      out.push(`<ol${st("ol")}>${items.join("")}</ol>`);
      continue;
    }

    // Paragraph
    const pLines = [stripped];
    i++;
    while (
      i < n &&
      lines[i].trim() &&
      !/^(#{1,6}\s|```|>|\||[-*]\s|\d+\.\s|!\[|-{3,}$)/.test(lines[i].trim())
    ) {
      pLines.push(lines[i].trim());
      i++;
    }
    const joined = pLines.map((pl) => renderInline(pl, styles, { inlineCss, keepLinks })).join("<br/>");
    out.push(`<p${st("p")}>${joined}</p>`);
  }

  // Compact inter-tag newlines so WeChat ProseMirror & Zhihu Draft.js never insert spurious empty paragraphs
  const bodyHtml = out.join("");
  return inlineCss ? `<section${st("section")}>${bodyHtml}</section>` : bodyHtml;
}

export function compileWechatInlineHtml(mdBody, themeId = "cyber-dark", customTheme = null, imageMap = {}) {
  return compileMarkdown(mdBody, { inlineCss: true, keepLinks: false, zhihuMode: false, themeId, customTheme, imageMap });
}

export function compileZhihuHtml(mdBody, imageMap = {}) {
  return compileMarkdown(mdBody, { inlineCss: false, keepLinks: true, zhihuMode: true, imageMap });
}
