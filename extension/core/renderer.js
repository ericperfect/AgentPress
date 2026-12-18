/**
 * AgentPress Browser-Native Canvas 2D Visual Renderer (Zero Python / Zero Playwright / Zero SVG CSS bugs)
 *
 * Renders pixel-crisp PNG assets directly inside Chrome in ~20ms per image:
 * - Xiaohongshu 3:4 cards (1080×1440) across 5 layouts: cover, bullets, compare, code, ending
 * - WeChat 2.35:1 cover (1800×766)
 * - Zhihu 16:9 cover (1600×900)
 * Supports all 3 curated themes (`cyber-dark`, `apple-light`, `warm-editorial`) with real
 * Canvas linear gradients, crisp CJK/Latin wrapping, rounded glass cards, and circular brand avatar.
 */

import { getTheme } from "./themes.js";

const FONT_SANS = '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif';
const FONT_MONO = '"Cascadia Mono", Consolas, Menlo, "Noto Sans SC", monospace';

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function fillRoundRect(ctx, x, y, w, h, r, fill, stroke = null, lineWidth = 1) {
  roundRectPath(ctx, x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

/**
 * Parse inline `<hl>...</hl>`, `<accent>...</accent>`, and `<br>` markers into styled runs.
 */
function parseRichRuns(text) {
  const normalized = String(text || "").replace(/<br\s*\/?>/gi, "\n");
  const lines = normalized.split("\n");
  return lines.map((line) => {
    const runs = [];
    const re = /<(hl|accent)>([\s\S]*?)<\/\1>/g;
    let lastIdx = 0;
    let m;
    while ((m = re.exec(line)) !== null) {
      if (m.index > lastIdx) {
        runs.push({ text: line.slice(lastIdx, m.index), style: "normal" });
      }
      runs.push({ text: m[2], style: m[1] });
      lastIdx = re.lastIndex;
    }
    if (lastIdx < line.length) {
      runs.push({ text: line.slice(lastIdx), style: "normal" });
    }
    return runs;
  });
}

function tokenizeMixed(str) {
  // Keep ASCII words/numbers together so English words like "AgentPress" or "MCP" don't split mid-word
  return str.match(/[A-Za-z0-9._:/-]+|\s+|./gu) || [];
}

function layoutRichLines(ctx, text, maxWidth, font) {
  ctx.font = font;
  const paragraphs = parseRichRuns(text);
  const visualLines = [];

  for (const runs of paragraphs) {
    let currentLine = [];
    let currentWidth = 0;

    for (const run of runs) {
      const tokens = tokenizeMixed(run.text);
      for (const tok of tokens) {
        const w = ctx.measureText(tok).width;
        if (currentWidth + w > maxWidth && currentLine.length > 0 && tok.trim()) {
          visualLines.push(currentLine);
          currentLine = [{ text: tok.trimStart(), style: run.style, width: ctx.measureText(tok.trimStart()).width }];
          currentWidth = currentLine[0].width;
        } else {
          currentLine.push({ text: tok, style: run.style, width: w });
          currentWidth += w;
        }
      }
    }
    if (currentLine.length) {
      visualLines.push(currentLine);
    }
  }
  return visualLines;
}

function drawRichText(ctx, text, x, y, maxWidth, { font, lineHeight, color, accentGrad, accentAmber }) {
  const lines = layoutRichLines(ctx, text, maxWidth, font);
  ctx.font = font;
  ctx.textBaseline = "top";
  let curY = y;

  for (const line of lines) {
    let curX = x;
    for (const seg of line) {
      if (seg.style === "hl") {
        ctx.fillStyle = accentGrad;
      } else if (seg.style === "accent") {
        ctx.fillStyle = accentAmber;
      } else {
        ctx.fillStyle = color;
      }
      ctx.fillText(seg.text, curX, curY);
      curX += seg.width;
    }
    curY += lineHeight;
  }
  return { height: lines.length * lineHeight, lineCount: lines.length };
}

function measureRichHeight(ctx, text, maxWidth, font, lineHeight) {
  const lines = layoutRichLines(ctx, text, maxWidth, font);
  return Math.max(1, lines.length) * lineHeight;
}

function drawBackdrop(ctx, w, h, c, { ringX, ringY, ringR }) {
  // Base linear gradient
  const bgGrad = ctx.createLinearGradient(0, 0, w * 0.65, h);
  bgGrad.addColorStop(0, c.bgStart);
  bgGrad.addColorStop(0.58, c.bgMid);
  bgGrad.addColorStop(1, c.bgEnd);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Ambient glows
  const g1 = ctx.createRadialGradient(w * 0.84, h * 0.14, 10, w * 0.84, h * 0.14, Math.max(w, h) * 0.52);
  g1.addColorStop(0, c.glowA);
  g1.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, w, h);

  const g2 = ctx.createRadialGradient(w * 0.12, h * 0.88, 10, w * 0.12, h * 0.88, Math.max(w, h) * 0.45);
  g2.addColorStop(0, c.glowB);
  g2.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, w, h);

  // Dot-matrix subtle grid
  ctx.fillStyle = c.dotColor;
  const step = 30;
  for (let gx = 32; gx < w - 24; gx += step) {
    for (let gy = 32; gy < h - 24; gy += step) {
      ctx.fillRect(gx, gy, 1.5, 1.5);
    }
  }

  // Concentric HUD rings
  ctx.save();
  ctx.strokeStyle = c.ringColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ringX, ringY, ringR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([7, 9]);
  ctx.beginPath();
  ctx.arc(ringX, ringY, ringR - 46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Subtle inner frame
  fillRoundRect(ctx, 24, 24, w - 48, h - 48, 24, null, c.frameBorder, 1.2);
}

function drawCircularAvatar(ctx, img, cx, cy, r, c, brandName) {
  // Glowing outer ring
  const ringGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  ringGrad.addColorStop(0, c.accent);
  ringGrad.addColorStop(1, c.accent2);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
  ctx.fillStyle = ringGrad;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  if (img) {
    ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = c.bgStart;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = c.accent;
    ctx.font = `800 ${Math.round(r * 0.9)}px ${FONT_SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((brandName || "A").slice(0, 1).toUpperCase(), cx, cy + 2);
  }
  ctx.restore();
}

function makeAccentGradient(ctx, x1, x2, c) {
  const g = ctx.createLinearGradient(x1, 0, x2, 0);
  g.addColorStop(0, c.accent);
  g.addColorStop(1, c.accent2);
  return g;
}

/**
 * Render a 1080×1440 Xiaohongshu 3:4 card onto a new HTMLCanvasElement.
 */
export async function renderXhsCardCanvas({
  card,
  index,
  total,
  themeId = "cyber-dark",
  customTheme = null,
  kicker = "AGENTPRESS · AI WORKFLOW",
  brand = {},
  avatarSrc = "",
  imageMap = {},
}) {
  const W = 1080;
  const H = 1440;
  const PAD_X = 68;
  const INNER_W = W - PAD_X * 2;
  const theme = getTheme(themeId, customTheme);
  const c = theme.canvas;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  const avatarImg = await loadImage(avatarSrc);
  const brandName = brand.brand_name || "AgentPress";
  const brandSub = brand.short_sub || "AI 技术与独立造物";
  const brandTagline = brand.tagline || "一份源稿，多平台高质量内容工作台。";

  drawBackdrop(ctx, W, H, c, { ringX: W - 110, ringY: 110, ringR: 300 });
  const accentGrad = makeAccentGradient(ctx, PAD_X, W - PAD_X, c);

  // ===== Topbar =====
  const topY = 66;
  ctx.beginPath();
  ctx.arc(PAD_X + 6, topY + 14, 6, 0, Math.PI * 2);
  ctx.fillStyle = c.accent2;
  ctx.fill();

  ctx.font = `700 22px ${FONT_MONO}`;
  ctx.fillStyle = c.accent;
  ctx.textBaseline = "top";
  ctx.fillText(String(card.kicker || kicker).toUpperCase(), PAD_X + 24, topY + 2);

  const pageLabel = `${String(index).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
  ctx.font = `600 21px ${FONT_MONO}`;
  const pillW = ctx.measureText(pageLabel).width + 36;
  fillRoundRect(ctx, W - PAD_X - pillW, topY - 4, pillW, 38, 19, c.surface, c.surfaceBorder, 1);
  ctx.fillStyle = c.textMuted;
  ctx.fillText(pageLabel, W - PAD_X - pillW + 18, topY + 4);

  ctx.strokeStyle = c.divider;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD_X, 128);
  ctx.lineTo(W - PAD_X, 128);
  ctx.stroke();

  // ===== Main Body =====
  const bodyTop = 166;
  const bodyBottom = 1310;
  const rawType = String(card.type || "").toLowerCase().trim();
  let ctype = "bullets";
  if (["cover", "hero", "title"].includes(rawType)) {
    ctype = "cover";
  } else if (["showcase", "image", "screenshot", "visual", "demo"].includes(rawType)) {
    ctype = "showcase";
  } else if (["compare", "comparison", "vs", "diff", "table"].includes(rawType)) {
    ctype = "compare";
  } else if (["code", "terminal", "snippet", "command"].includes(rawType)) {
    ctype = "code";
  } else if (["ending", "summary", "outro", "conclusion", "cta"].includes(rawType)) {
    ctype = "ending";
  } else if (["bullets", "points", "list", "steps", "tips", "highlights", "features", ""].includes(rawType)) {
    ctype = card.image ? "showcase" : "bullets";
  } else if (card.image) {
    ctype = "showcase";
  } else if (card.code) {
    ctype = "code";
  } else if (card.old_items || card.new_items || card.rows) {
    ctype = "compare";
  } else if (card.summary || card.question) {
    ctype = "ending";
  } else {
    ctype = "bullets";
  }
  const cardLead = card.lead || card.subtitle || "";

  if (ctype === "cover") {
    let y = 260;
    if (card.eyebrow) {
      ctx.font = `600 24px ${FONT_SANS}`;
      const ew = ctx.measureText(card.eyebrow).width + 44;
      fillRoundRect(ctx, PAD_X, y, ew, 48, 24, c.accentSoft, c.accentBorder, 1.2);
      ctx.fillStyle = c.accent;
      ctx.fillText(card.eyebrow, PAD_X + 22, y + 11);
      y += 82;
    }

    const titleRes = drawRichText(ctx, card.title || "", PAD_X, y, INNER_W, {
      font: `900 76px ${FONT_SANS}`,
      lineHeight: 96,
      color: c.textPrimary,
      accentGrad,
      accentAmber: c.amber,
    });
    y += titleRes.height + 34;

    if (card.subtitle) {
      const subRes = drawRichText(ctx, card.subtitle, PAD_X, y, INNER_W - 20, {
        font: `400 32px ${FONT_SANS}`,
        lineHeight: 50,
        color: c.textSoft,
        accentGrad,
        accentAmber: c.amber,
      });
      y += subRes.height + 42;
    }

    if (card.pills && card.pills.length) {
      let px = PAD_X;
      ctx.font = `600 24px ${FONT_SANS}`;
      for (const pill of card.pills) {
        const pw = ctx.measureText(pill).width + 44;
        if (px + pw > W - PAD_X) {
          px = PAD_X;
          y += 64;
        }
        fillRoundRect(ctx, px, y, pw, 52, 14, c.surface, c.surfaceBorder, 1.2);
        ctx.fillStyle = c.textBody;
        ctx.fillText(pill, px + 22, y + 13);
        px += pw + 16;
      }
      y += 88;
    }

    if (card.metrics && card.metrics.length) {
      const cols = Math.min(3, card.metrics.length);
      const gap = 18;
      const boxW = (INNER_W - gap * (cols - 1)) / cols;
      card.metrics.slice(0, 3).forEach((m, i) => {
        const bx = PAD_X + i * (boxW + gap);
        fillRoundRect(ctx, bx, y, boxW, 134, 20, c.surface, c.surfaceBorder, 1.2);
        ctx.font = `800 38px ${FONT_MONO}`;
        ctx.fillStyle = c.accent;
        ctx.fillText(String(m.value || ""), bx + 24, y + 26);
        ctx.font = `400 22px ${FONT_SANS}`;
        ctx.fillStyle = c.textMuted;
        ctx.fillText(String(m.label || ""), bx + 24, y + 82);
      });
    }
  } else if (ctype === "bullets") {
    let y = bodyTop + 14;
    const tRes = drawRichText(ctx, card.title || "", PAD_X, y, INNER_W, {
      font: `800 52px ${FONT_SANS}`,
      lineHeight: 68,
      color: c.textPrimary,
      accentGrad,
      accentAmber: c.amber,
    });
    y += tRes.height + 16;

    if (cardLead) {
      const lRes = drawRichText(ctx, cardLead, PAD_X, y, INNER_W, {
        font: `400 27px ${FONT_SANS}`,
        lineHeight: 42,
        color: c.textSoft,
        accentGrad,
        accentAmber: c.amber,
      });
      y += lRes.height + 30;
    }

    const rawItems = card.items || card.steps || card.points || card.bullets || [];
    const items = rawItems.map((it, idx) =>
      typeof it === "string"
        ? { num: String(idx + 1).padStart(2, "0"), title: it, desc: "" }
        : {
            num: it.num || String(idx + 1).padStart(2, "0"),
            title: it.title || it.label || it.name || "",
            desc: it.desc || it.description || it.detail || it.text || "",
          }
    );
    if (!items.length && (card.body || card.text)) {
      items.push({ num: "01", title: card.tag || "核心要点", desc: card.body || card.text });
    }
    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      const textW = INNER_W - 140;
      const descH = item.desc ? measureRichHeight(ctx, item.desc, textW, `400 24px ${FONT_SANS}`, 38) : 0;
      const cardH = Math.max(item.desc ? 122 : 96, 74 + descH + (item.desc ? 22 : 8));
      fillRoundRect(ctx, PAD_X, y, INNER_W, cardH, 22, c.surface, c.surfaceBorder, 1.2);

      // Index badge
      fillRoundRect(ctx, PAD_X + 28, y + 26, 54, 54, 14, c.accentSoft, c.accentBorder, 1.2);
      ctx.font = `700 23px ${FONT_MONO}`;
      ctx.fillStyle = c.accent;
      ctx.textAlign = "center";
      ctx.fillText(String(item.num || String(idx + 1).padStart(2, "0")), PAD_X + 55, y + 40);
      ctx.textAlign = "left";

      drawRichText(ctx, item.title || "", PAD_X + 104, y + (item.desc ? 24 : 34), textW, {
        font: `700 30px ${FONT_SANS}`,
        lineHeight: 40,
        color: c.textPrimary,
        accentGrad,
        accentAmber: c.amber,
      });
      if (item.desc) {
        drawRichText(ctx, item.desc, PAD_X + 104, y + 72, textW, {
          font: `400 24px ${FONT_SANS}`,
          lineHeight: 38,
          color: c.textSoft,
          accentGrad,
          accentAmber: c.amber,
        });
      }
      y += cardH + 20;
    }

    if (card.callout) {
      const cH = measureRichHeight(ctx, card.callout, INNER_W - 56, `500 25px ${FONT_SANS}`, 38) + 46;
      const cy = Math.max(y + 10, bodyBottom - cH - 12);
      fillRoundRect(ctx, PAD_X, cy, INNER_W, cH, 18, c.accentSoft, c.accentBorder, 1.2);
      drawRichText(ctx, card.callout, PAD_X + 28, cy + 23, INNER_W - 56, {
        font: `500 25px ${FONT_SANS}`,
        lineHeight: 38,
        color: c.textBody,
        accentGrad,
        accentAmber: c.amber,
      });
    }
  } else if (ctype === "compare") {
    let y = bodyTop + 20;
    const tRes = drawRichText(ctx, card.title || "", PAD_X, y, INNER_W, {
      font: `800 52px ${FONT_SANS}`,
      lineHeight: 68,
      color: c.textPrimary,
      accentGrad,
      accentAmber: c.amber,
    });
    y += tRes.height + 14;
    if (cardLead) {
      const lRes = drawRichText(ctx, cardLead, PAD_X, y, INNER_W, {
        font: `400 27px ${FONT_SANS}`,
        lineHeight: 42,
        color: c.textSoft,
        accentGrad,
        accentAmber: c.amber,
      });
      y += lRes.height + 32;
    }

    const hasOldNew = (card.old_items && card.old_items.length) || (card.new_items && card.new_items.length);
    if (!hasOldNew && Array.isArray(card.rows) && card.rows.length) {
      const headers = Array.isArray(card.headers) && card.headers.length ? card.headers : ["维度", "旧方案", "新方案"];
      const colCount = Math.min(3, Math.max(2, headers.length));
      const colWidths =
        colCount === 3
          ? [Math.round(INNER_W * 0.24), Math.round(INNER_W * 0.36), INNER_W - Math.round(INNER_W * 0.6)]
          : [Math.round(INNER_W * 0.42), INNER_W - Math.round(INNER_W * 0.42)];

      fillRoundRect(ctx, PAD_X, y, INNER_W, 64, 16, c.accentSoft, c.accentBorder, 1.2);
      let hx = PAD_X;
      ctx.font = `700 24px ${FONT_SANS}`;
      for (let ci = 0; ci < colCount; ci++) {
        ctx.fillStyle = ci === colCount - 1 ? c.accent : c.textPrimary;
        ctx.fillText(String(headers[ci] || ""), hx + 22, y + 19);
        hx += colWidths[ci];
      }
      y += 78;

      for (const row of card.rows.slice(0, 6)) {
        const cells = Array.isArray(row) ? row : [row.label || "", row.old || "", row.new || ""];
        let rowH = 88;
        for (let ci = 0; ci < colCount; ci++) {
          const hNeeded =
            measureRichHeight(ctx, String(cells[ci] || ""), colWidths[ci] - 40, `400 23px ${FONT_SANS}`, 34) + 36;
          if (hNeeded > rowH) rowH = hNeeded;
        }
        fillRoundRect(ctx, PAD_X, y, INNER_W, rowH, 18, c.surface, c.surfaceBorder, 1.1);
        let rx = PAD_X;
        for (let ci = 0; ci < colCount; ci++) {
          drawRichText(ctx, String(cells[ci] || ""), rx + 22, y + 18, colWidths[ci] - 40, {
            font: ci === 0 ? `700 24px ${FONT_SANS}` : `400 23px ${FONT_SANS}`,
            lineHeight: 34,
            color: ci === 0 ? c.textPrimary : ci === colCount - 1 ? c.accent : c.textSoft,
            accentGrad,
            accentAmber: c.amber,
          });
          rx += colWidths[ci];
        }
        y += rowH + 16;
      }
    } else {
    const drawPanel = (label, items, isOld) => {
      const itemW = INNER_W - 110;
      let innerH = 74;
      for (const it of items) {
        innerH += measureRichHeight(ctx, it, itemW, `400 26px ${FONT_SANS}`, 40) + 18;
      }
      const panelH = innerH + 28;
      fillRoundRect(
        ctx,
        PAD_X,
        y,
        INNER_W,
        panelH,
        24,
        isOld ? c.dangerBg : c.goodBg,
        isOld ? c.dangerBorder : c.accentBorder,
        1.4
      );
      ctx.font = `700 22px ${FONT_SANS}`;
      const bw = ctx.measureText(label).width + 36;
      fillRoundRect(
        ctx,
        PAD_X + 32,
        y + 28,
        bw,
        40,
        20,
        isOld ? c.dangerBadgeBg : c.accentSoft,
        null
      );
      ctx.fillStyle = isOld ? c.dangerText : c.accent;
      ctx.fillText(label, PAD_X + 50, y + 36);

      let iy = y + 88;
      for (const it of items) {
        ctx.font = `800 26px ${FONT_MONO}`;
        ctx.fillStyle = isOld ? c.dangerText : c.accent2;
        ctx.fillText(isOld ? "×" : "✓", PAD_X + 34, iy + 2);
        const r = drawRichText(ctx, it, PAD_X + 68, iy, itemW, {
          font: `400 26px ${FONT_SANS}`,
          lineHeight: 40,
          color: isOld ? c.textSoft : c.textBody,
          accentGrad,
          accentAmber: c.amber,
        });
        iy += r.height + 18;
      }
      y += panelH + 24;
    };

    drawPanel(card.old_label || "常见痛点", card.old_items || [], true);
    drawPanel(card.new_label || "更优解法", card.new_items || [], false);
    }
    if (card.callout) {
      const cH = measureRichHeight(ctx, card.callout, INNER_W - 56, `500 25px ${FONT_SANS}`, 38) + 46;
      const cy = Math.max(y + 10, bodyBottom - cH - 12);
      if (cy + cH <= bodyBottom + 10) {
        fillRoundRect(ctx, PAD_X, cy, INNER_W, cH, 18, c.accentSoft, c.accentBorder, 1.2);
        drawRichText(ctx, card.callout, PAD_X + 28, cy + 23, INNER_W - 56, {
          font: `500 25px ${FONT_SANS}`,
          lineHeight: 38,
          color: c.textBody,
          accentGrad,
          accentAmber: c.amber,
        });
      }
    }
  } else if (ctype === "code") {
    let y = bodyTop + 26;
    const tRes = drawRichText(ctx, card.title || "", PAD_X, y, INNER_W, {
      font: `800 52px ${FONT_SANS}`,
      lineHeight: 68,
      color: c.textPrimary,
      accentGrad,
      accentAmber: c.amber,
    });
    y += tRes.height + 14;
    if (cardLead) {
      const lRes = drawRichText(ctx, cardLead, PAD_X, y, INNER_W, {
        font: `400 27px ${FONT_SANS}`,
        lineHeight: 42,
        color: c.textSoft,
        accentGrad,
        accentAmber: c.amber,
      });
      y += lRes.height + 30;
    }

    const codeLines = String(card.code || "").split(/\r?\n/);
    const termH = Math.max(260, 62 + codeLines.length * 40 + 44);
    fillRoundRect(ctx, PAD_X, y, INNER_W, termH, 22, c.termBg, c.accentBorder, 1.3);
    fillRoundRect(ctx, PAD_X + 1, y + 1, INNER_W - 2, 54, 20, c.termHeaderBg, null);

    // Traffic lights
    ["#FF5F56", "#FFBD2E", "#27C93F"].forEach((col, i) => {
      ctx.beginPath();
      ctx.arc(PAD_X + 30 + i * 24, y + 28, 7, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    });
    ctx.font = `500 19px ${FONT_MONO}`;
    ctx.fillStyle = "#94A3B8";
    ctx.textAlign = "right";
    ctx.fillText(card.terminal_title || "terminal — agentpress", W - PAD_X - 24, y + 18);
    ctx.textAlign = "left";

    let cy = y + 80;
    ctx.font = `500 22px ${FONT_MONO}`;
    for (const line of codeLines) {
      ctx.fillStyle = line.trim().startsWith("#") ? c.codeComment : c.codeCmd;
      ctx.fillText(line.slice(0, 64), PAD_X + 28, cy);
      cy += 40;
    }
    y += termH + 26;

    if (card.notes && card.notes.length) {
      const cols = 2;
      const gap = 18;
      const nw = (INNER_W - gap) / cols;
      card.notes.slice(0, 2).forEach((note, i) => {
        const nx = PAD_X + i * (nw + gap);
        fillRoundRect(ctx, nx, y, nw, 152, 20, c.surface, c.surfaceBorder, 1.2);
        ctx.font = `700 25px ${FONT_SANS}`;
        ctx.fillStyle = c.accent;
        ctx.fillText(note.title || "", nx + 24, y + 24);
        drawRichText(ctx, note.desc || "", nx + 24, y + 66, nw - 48, {
          font: `400 22px ${FONT_SANS}`,
          lineHeight: 34,
          color: c.textSoft,
          accentGrad,
          accentAmber: c.amber,
        });
      });
    }
  } else if (ctype === "showcase") {
    let y = bodyTop + 10;
    const tRes = drawRichText(ctx, card.title || "产品效果实拍", PAD_X, y, INNER_W, {
      font: `800 50px ${FONT_SANS}`,
      lineHeight: 66,
      color: c.textPrimary,
      accentGrad,
      accentAmber: c.amber,
    });
    y += tRes.height + 14;

    if (cardLead) {
      const lRes = drawRichText(ctx, cardLead, PAD_X, y, INNER_W, {
        font: `400 26px ${FONT_SANS}`,
        lineHeight: 40,
        color: c.textSoft,
        accentGrad,
        accentAmber: c.amber,
      });
      y += lRes.height + 24;
    } else {
      y += 12;
    }

    const rawImgKey = String(card.image || "").trim();
    const normImgKey = rawImgKey.replace(/^\.\//, "");
    const resolvedImgSrc = imageMap[rawImgKey] || imageMap[normImgKey] || rawImgKey;
    const showcaseImg = resolvedImgSrc ? await loadImage(resolvedImgSrc) : null;

    const hasNotes = Array.isArray(card.notes) && card.notes.length > 0;
    const hasCallout = Boolean(card.callout);
    const reservedBottom = hasNotes ? 196 : hasCallout ? 116 : 24;
    const maxFrameH = Math.max(360, Math.min(640, bodyBottom - y - reservedBottom));
    const headerH = 46;
    const padImg = 10;
    const availW = INNER_W - padImg * 2;
    const availH = maxFrameH - headerH - padImg * 2;

    let drawW = availW;
    let drawH = Math.min(availH, Math.round(availW / 1.67));
    if (showcaseImg && showcaseImg.naturalWidth > 0 && showcaseImg.naturalHeight > 0) {
      const aspect = showcaseImg.naturalWidth / showcaseImg.naturalHeight;
      drawW = availW;
      drawH = Math.round(drawW / aspect);
      if (drawH > availH) {
        drawH = availH;
        drawW = Math.round(drawH * aspect);
      }
    }
    const frameH = headerH + drawH + padImg * 2;

    // Elevated window frame
    fillRoundRect(ctx, PAD_X, y, INNER_W, frameH, 22, c.termBg, c.accentBorder, 1.4);
    fillRoundRect(ctx, PAD_X + 1, y + 1, INNER_W - 2, headerH, 20, c.termHeaderBg, null);

    ["#FF5F56", "#FFBD2E", "#27C93F"].forEach((col, i) => {
      ctx.beginPath();
      ctx.arc(PAD_X + 28 + i * 22, y + headerH / 2, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    });
    ctx.font = `500 18px ${FONT_MONO}`;
    ctx.fillStyle = "#94A3B8";
    ctx.textAlign = "right";
    ctx.fillText(card.image_label || card.badge || "AgentPress · Live Showcase", W - PAD_X - 22, y + 14);
    ctx.textAlign = "left";

    const imgX = PAD_X + Math.round((INNER_W - drawW) / 2);
    const imgY = y + headerH + padImg;
    if (showcaseImg) {
      ctx.save();
      roundRectPath(ctx, imgX, imgY, drawW, drawH, 12);
      ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(showcaseImg, imgX, imgY, drawW, drawH);
      ctx.restore();
      ctx.save();
      roundRectPath(ctx, imgX, imgY, drawW, drawH, 12);
      ctx.strokeStyle = c.surfaceBorder;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    } else {
      fillRoundRect(ctx, imgX, imgY, drawW, drawH, 12, c.surface, c.surfaceBorder, 1);
      ctx.font = `500 24px ${FONT_SANS}`;
      ctx.fillStyle = c.textMuted;
      ctx.textAlign = "center";
      ctx.fillText(rawImgKey ? `待加载配图：${rawImgKey}` : "未配置 showcase.image", imgX + drawW / 2, imgY + drawH / 2 - 12);
      ctx.textAlign = "left";
    }
    y += frameH + 24;

    if (hasNotes) {
      const cols = Math.min(2, card.notes.length);
      const gap = 18;
      const nw = (INNER_W - gap * (cols - 1)) / cols;
      const noteH = Math.min(168, Math.max(134, bodyBottom - y - 10));
      card.notes.slice(0, 2).forEach((note, i) => {
        const nx = PAD_X + i * (nw + gap);
        fillRoundRect(ctx, nx, y, nw, noteH, 20, c.surface, c.surfaceBorder, 1.2);
        ctx.font = `700 24px ${FONT_SANS}`;
        ctx.fillStyle = c.accent;
        ctx.fillText(note.title || "", nx + 24, y + 22);
        drawRichText(ctx, note.desc || "", nx + 24, y + 62, nw - 48, {
          font: `400 21px ${FONT_SANS}`,
          lineHeight: 33,
          color: c.textSoft,
          accentGrad,
          accentAmber: c.amber,
        });
      });
    } else if (hasCallout) {
      fillRoundRect(ctx, PAD_X, y, INNER_W, 88, 18, c.accentSoft, c.accentBorder, 1.2);
      drawRichText(ctx, card.callout, PAD_X + 26, y + 24, INNER_W - 52, {
        font: `600 24px ${FONT_SANS}`,
        lineHeight: 38,
        color: c.textPrimary,
        accentGrad,
        accentAmber: c.amber,
      });
    }
  } else if (ctype === "ending") {
    let y = bodyTop + 70;
    const tRes = drawRichText(ctx, card.title || "写在最后", PAD_X, y, INNER_W, {
      font: `800 54px ${FONT_SANS}`,
      lineHeight: 70,
      color: c.textPrimary,
      accentGrad,
      accentAmber: c.amber,
    });
    y += tRes.height + 34;

    // Summary box
    const sumItems = (card.summary || card.points || card.items || []).map((s) =>
      typeof s === "string" ? s : `${s.title || ""}${s.desc ? `：${s.desc}` : ""}`
    );
    let sumH = 44;
    for (const s of sumItems) {
      sumH += measureRichHeight(ctx, s, INNER_W - 110, `400 27px ${FONT_SANS}`, 42) + 22;
    }
    fillRoundRect(ctx, PAD_X, y, INNER_W, sumH + 20, 26, c.surfaceStrong, c.surfaceBorder, 1.2);
    let sy = y + 32;
    for (const s of sumItems) {
      ctx.font = `800 27px ${FONT_MONO}`;
      ctx.fillStyle = c.accent2;
      ctx.fillText("▸", PAD_X + 34, sy + 2);
      const r = drawRichText(ctx, s, PAD_X + 68, sy, INNER_W - 110, {
        font: `400 27px ${FONT_SANS}`,
        lineHeight: 42,
        color: c.textBody,
        accentGrad,
        accentAmber: c.amber,
      });
      sy += r.height + 22;
    }
    y += sumH + 52;

    if (card.question) {
      const qH = measureRichHeight(ctx, card.question, INNER_W - 68, `700 30px ${FONT_SANS}`, 46) + 96;
      fillRoundRect(ctx, PAD_X, y, INNER_W, qH, 24, c.accentSoft, c.accentBorder, 1.3);
      ctx.font = `700 21px ${FONT_MONO}`;
      ctx.fillStyle = c.accent;
      ctx.fillText("// 评论区聊聊", PAD_X + 34, y + 28);
      drawRichText(ctx, card.question, PAD_X + 34, y + 66, INNER_W - 68, {
        font: `700 30px ${FONT_SANS}`,
        lineHeight: 46,
        color: c.textPrimary,
        accentGrad,
        accentAmber: c.amber,
      });
      y += qH + 30;
    }

    // Hero brand card
    fillRoundRect(ctx, PAD_X, y, INNER_W, 162, 24, c.surface, c.surfaceBorder, 1.2);
    drawCircularAvatar(ctx, avatarImg, PAD_X + 86, y + 81, 52, c, brandName);
    ctx.font = `800 32px ${FONT_SANS}`;
    ctx.fillStyle = c.textPrimary;
    ctx.fillText(brandName, PAD_X + 166, y + 36);
    drawRichText(ctx, brandTagline, PAD_X + 166, y + 84, INNER_W - 200, {
      font: `400 22px ${FONT_SANS}`,
      lineHeight: 33,
      color: c.textSoft,
      accentGrad,
      accentAmber: c.amber,
    });
  }

  // ===== Footer =====
  ctx.strokeStyle = c.divider;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD_X, 1326);
  ctx.lineTo(W - PAD_X, 1326);
  ctx.stroke();

  if (ctype !== "ending") {
    drawCircularAvatar(ctx, avatarImg, PAD_X + 27, 1378, 25, c, brandName);
    ctx.font = `700 23px ${FONT_SANS}`;
    ctx.fillStyle = c.textBody;
    ctx.fillText(brandName, PAD_X + 68, 1352);
    ctx.font = `400 18px ${FONT_SANS}`;
    ctx.fillStyle = c.textMuted;
    ctx.fillText(brandSub, PAD_X + 68, 1384);
  }

  ctx.font = `600 20px ${FONT_MONO}`;
  ctx.fillStyle = c.textMuted;
  ctx.textAlign = "right";
  ctx.fillText(index === total ? "END OF LOG" : "SWIPE →", W - PAD_X, 1368);
  ctx.textAlign = "left";

  return canvas;
}

/**
 * Render WeChat (1800×766) or Zhihu (1600×900) Cover PNG onto a Canvas.
 */
export async function renderCoverCanvas({
  cover = {},
  ratio = "wechat", // "wechat" (1800x766) | "zhihu" (1600x900)
  themeId = "cyber-dark",
  customTheme = null,
  brand = {},
  avatarSrc = "",
}) {
  const isWechat = ratio === "wechat";
  const W = isWechat ? 1800 : 1600;
  const H = isWechat ? 766 : 900;
  const PAD_X = 96;
  const theme = getTheme(themeId, customTheme);
  const c = theme.canvas;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  const avatarImg = await loadImage(avatarSrc);
  const brandName = brand.brand_name || "AgentPress";
  const footerTag = cover.footer_tag || brand.short_sub || "AI 技术与独立造物";

  const avatarR = isWechat ? 162 : 182;
  const avatarCX = W - PAD_X - avatarR - 18;
  const avatarCY = H / 2;

  drawBackdrop(ctx, W, H, c, { ringX: avatarCX, ringY: avatarCY, ringR: avatarR + 125 });

  const textMaxW = avatarCX - avatarR - PAD_X - 70;
  const accentGrad = makeAccentGradient(ctx, PAD_X, PAD_X + textMaxW, c);

  // Compute total left block height for clean vertical centering
  const badgeText = String(cover.badge || "AGENTPRESS · WORKFLOW").toUpperCase();
  const titleFont = `900 ${isWechat ? 70 : 68}px ${FONT_SANS}`;
  const titleLH = isWechat ? 88 : 86;
  const subFont = `400 30px ${FONT_SANS}`;
  const subLH = 46;

  const titleH = measureRichHeight(ctx, cover.title || "标题预览", textMaxW, titleFont, titleLH);
  const subH = cover.subtitle ? measureRichHeight(ctx, cover.subtitle, textMaxW, subFont, subLH) : 0;
  const totalH = 44 + 28 + titleH + (subH ? 22 + subH : 0) + 34 + 28;
  let y = Math.round((H - totalH) / 2);

  // Badge pill
  ctx.font = `700 20px ${FONT_MONO}`;
  const bw = ctx.measureText(badgeText).width + 54;
  fillRoundRect(ctx, PAD_X, y, bw, 44, 22, c.accentSoft, c.accentBorder, 1.2);
  ctx.beginPath();
  ctx.arc(PAD_X + 20, y + 22, 5, 0, Math.PI * 2);
  ctx.fillStyle = c.accent2;
  ctx.fill();
  ctx.fillStyle = c.accent;
  ctx.textBaseline = "top";
  ctx.fillText(badgeText, PAD_X + 34, y + 11);
  y += 72;

  // Title
  const tRes = drawRichText(ctx, cover.title || "标题预览", PAD_X, y, textMaxW, {
    font: titleFont,
    lineHeight: titleLH,
    color: c.textPrimary,
    accentGrad,
    accentAmber: c.amber,
  });
  y += tRes.height + 22;

  // Subtitle
  if (cover.subtitle) {
    const sRes = drawRichText(ctx, cover.subtitle, PAD_X, y, textMaxW, {
      font: subFont,
      lineHeight: subLH,
      color: c.textSoft,
      accentGrad,
      accentAmber: c.amber,
    });
    y += sRes.height + 34;
  } else {
    y += 16;
  }

  // Footer brand line
  ctx.font = `700 22px ${FONT_SANS}`;
  ctx.fillStyle = c.textBody;
  ctx.fillText(brandName, PAD_X, y);
  const bNameW = ctx.measureText(brandName).width;
  ctx.font = `400 22px ${FONT_SANS}`;
  ctx.fillStyle = c.textMuted;
  ctx.fillText(`  ·  ${footerTag}`, PAD_X + bNameW, y);

  // Right avatar with halo
  drawCircularAvatar(ctx, avatarImg, avatarCX, avatarCY, avatarR, c, brandName);

  return canvas;
}

export function canvasToBase64Png(canvas) {
  const dataUrl = canvas.toDataURL("image/png");
  return {
    dataUrl,
    base64: dataUrl.split(",")[1] || "",
    mimeType: "image/png",
  };
}
