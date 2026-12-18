/**
 * AgentPress Visual Themes (3 Curated Styles)
 *
 * 1. cyber-dark     — Linear / Vercel deep obsidian + ice-cyan & mint gradient
 * 2. apple-light    — Apple Keynote clean alabaster + crisp ink + cobalt accent
 * 3. warm-editorial — Editorial paper cream + espresso charcoal + warm amber
 */

export const THEMES = {
  "cyber-dark": {
    id: "cyber-dark",
    name: "赛博暗黑",
    subtitle: "Linear / Vercel 极客暗黑 · 冰青渐变",
    badge: "AI · 开源首选",
    isDark: true,
    canvas: {
      bgStart: "#0E1622",
      bgMid: "#080C12",
      bgEnd: "#05080D",
      glowA: "rgba(34, 211, 238, 0.19)",
      glowB: "rgba(0, 240, 181, 0.12)",
      dotColor: "rgba(148, 163, 184, 0.15)",
      frameBorder: "rgba(255, 255, 255, 0.08)",
      ringColor: "rgba(34, 211, 238, 0.18)",
      surface: "rgba(17, 25, 39, 0.90)",
      surfaceStrong: "rgba(20, 31, 48, 0.96)",
      surfaceBorder: "rgba(255, 255, 255, 0.09)",
      accent: "#22D3EE",
      accent2: "#00F0B5",
      accentSoft: "rgba(34, 211, 238, 0.11)",
      accentBorder: "rgba(34, 211, 238, 0.36)",
      amber: "#FF7A45",
      textPrimary: "#FFFFFF",
      textBody: "#EEF4FA",
      textSoft: "#B8C4D4",
      textMuted: "#7F8FA6",
      dangerBg: "rgba(244, 63, 94, 0.09)",
      dangerBorder: "rgba(244, 63, 94, 0.28)",
      dangerBadgeBg: "rgba(244, 63, 94, 0.18)",
      dangerText: "#FDA4AF",
      goodBg: "rgba(14, 34, 48, 0.95)",
      termBg: "#05090E",
      termHeaderBg: "rgba(255, 255, 255, 0.045)",
      codeComment: "#64748B",
      codeCmd: "#67E8F9",
      divider: "rgba(255, 255, 255, 0.08)",
    },
    wechat: {
      accent: "#0891B2",
      accentBright: "#06B6D4",
      h2Bg: "#F0F9FF",
      h3Color: "#0E7490",
      text: "#1F2937",
      strong: "#0F172A",
      muted: "#64748B",
      quoteBg: "#F8FAFC",
      quoteText: "#334155",
      codeColor: "#0E7490",
      codeBg: "#ECFEFF",
      codeBorder: "#CFFAFE",
      preBg: "#0D1520",
      preText: "#E6EDF3",
      thBg: "#0F172A",
      thText: "#F8FAFC",
      thStrong: "#22D3EE",
      thBorder: "#1E293B",
      tdBorder: "#E2E8F0",
    },
  },

  "apple-light": {
    id: "apple-light",
    name: "极简苹果白",
    subtitle: "Apple Keynote 洁净白底 · 蓝青高对比",
    badge: "方法论 · 深度评测",
    isDark: false,
    canvas: {
      bgStart: "#FFFFFF",
      bgMid: "#F8FAFC",
      bgEnd: "#EEF2F7",
      glowA: "rgba(2, 132, 199, 0.10)",
      glowB: "rgba(13, 148, 136, 0.08)",
      dotColor: "rgba(15, 23, 42, 0.08)",
      frameBorder: "rgba(15, 23, 42, 0.08)",
      ringColor: "rgba(2, 132, 199, 0.14)",
      surface: "rgba(255, 255, 255, 0.94)",
      surfaceStrong: "#FFFFFF",
      surfaceBorder: "rgba(15, 23, 42, 0.10)",
      accent: "#0284C7",
      accent2: "#0D9488",
      accentSoft: "rgba(2, 132, 199, 0.09)",
      accentBorder: "rgba(2, 132, 199, 0.30)",
      amber: "#EA580C",
      textPrimary: "#0F172A",
      textBody: "#1E293B",
      textSoft: "#475569",
      textMuted: "#64748B",
      dangerBg: "rgba(225, 29, 72, 0.05)",
      dangerBorder: "rgba(225, 29, 72, 0.22)",
      dangerBadgeBg: "rgba(225, 29, 72, 0.11)",
      dangerText: "#BE123C",
      goodBg: "rgba(240, 249, 255, 0.95)",
      termBg: "#0F172A",
      termHeaderBg: "rgba(255, 255, 255, 0.06)",
      codeComment: "#94A3B8",
      codeCmd: "#38BDF8",
      divider: "rgba(15, 23, 42, 0.09)",
    },
    wechat: {
      accent: "#0284C7",
      accentBright: "#0EA5E9",
      h2Bg: "#F1F5F9",
      h3Color: "#0369A1",
      text: "#1E293B",
      strong: "#0F172A",
      muted: "#64748B",
      quoteBg: "#F8FAFC",
      quoteText: "#334155",
      codeColor: "#0369A1",
      codeBg: "#F0F9FF",
      codeBorder: "#BAE6FD",
      preBg: "#0F172A",
      preText: "#F1F5F9",
      thBg: "#1E293B",
      thText: "#F8FAFC",
      thStrong: "#38BDF8",
      thBorder: "#334155",
      tdBorder: "#E2E8F0",
    },
  },

  "warm-editorial": {
    id: "warm-editorial",
    name: "暖调杂志风",
    subtitle: "高级暖白纸感 · 炭黑与琥珀金点缀",
    badge: "复盘 · 清醒杂谈",
    isDark: false,
    canvas: {
      bgStart: "#FCF9F4",
      bgMid: "#F7F1E8",
      bgEnd: "#EFE6D8",
      glowA: "rgba(217, 119, 6, 0.12)",
      glowB: "rgba(180, 83, 9, 0.07)",
      dotColor: "rgba(120, 113, 108, 0.12)",
      frameBorder: "rgba(28, 25, 23, 0.09)",
      ringColor: "rgba(217, 119, 6, 0.18)",
      surface: "rgba(255, 252, 247, 0.94)",
      surfaceStrong: "#FFFDF9",
      surfaceBorder: "rgba(28, 25, 23, 0.10)",
      accent: "#B45309",
      accent2: "#D97706",
      accentSoft: "rgba(217, 119, 6, 0.10)",
      accentBorder: "rgba(217, 119, 6, 0.34)",
      amber: "#C2410C",
      textPrimary: "#1C1917",
      textBody: "#292524",
      textSoft: "#57534E",
      textMuted: "#78716C",
      dangerBg: "rgba(190, 18, 60, 0.05)",
      dangerBorder: "rgba(190, 18, 60, 0.22)",
      dangerBadgeBg: "rgba(190, 18, 60, 0.11)",
      dangerText: "#9F1239",
      goodBg: "rgba(255, 251, 235, 0.96)",
      termBg: "#1C1917",
      termHeaderBg: "rgba(255, 255, 255, 0.06)",
      codeComment: "#A8A29E",
      codeCmd: "#FBBF24",
      divider: "rgba(28, 25, 23, 0.10)",
    },
    wechat: {
      accent: "#B45309",
      accentBright: "#D97706",
      h2Bg: "#FEF3C7",
      h3Color: "#92400E",
      text: "#292524",
      strong: "#1C1917",
      muted: "#78716C",
      quoteBg: "#FAF5EE",
      quoteText: "#44403C",
      codeColor: "#92400E",
      codeBg: "#FFFBEB",
      codeBorder: "#FDE68A",
      preBg: "#1C1917",
      preText: "#F5F5F4",
      thBg: "#292524",
      thText: "#FAFAF9",
      thStrong: "#FBBF24",
      thBorder: "#44403C",
      tdBorder: "#E7E5E4",
    },
  },
};

export const THEME_LIST = Object.values(THEMES);

/**
 * Resolve either a built-in theme ID or a custom theme palette (`themeId === "custom"` or object).
 * Allows AI agents or creators to pass lightweight color overrides (flat keys like `accent`, `bgStart`
 * OR nested `canvas` / `wechat` blocks) without defining all 40+ palette tokens.
 */
export function resolveTheme(themeOrId, customTheme = null) {
  if (themeOrId && typeof themeOrId === "object" && themeOrId.canvas && themeOrId.wechat) {
    return themeOrId;
  }
  const id = String(themeOrId || "cyber-dark");
  if (id === "custom" && customTheme && typeof customTheme === "object") {
    const base = customTheme.isDark === false ? THEMES["apple-light"] : THEMES["cyber-dark"];
    const c = customTheme.canvas || {};
    const w = customTheme.wechat || {};
    const flatAccent = customTheme.accent || c.accent || w.accent;
    const flatAccent2 = customTheme.accent2 || c.accent2 || flatAccent;
    const flatBg = customTheme.bg || customTheme.bgStart || c.bgStart;

    return {
      ...base,
      id: "custom",
      name: customTheme.name || "自定义风格",
      subtitle: customTheme.subtitle || "AI / 创作者自定义配色方案",
      badge: customTheme.badge || "CUSTOM",
      isDark: customTheme.isDark !== undefined ? Boolean(customTheme.isDark) : base.isDark,
      canvas: {
        ...base.canvas,
        ...(flatBg ? { bgStart: flatBg, bgMid: customTheme.bgMid || flatBg, bgEnd: customTheme.bgEnd || flatBg } : {}),
        ...(customTheme.surface ? { surface: customTheme.surface, surfaceStrong: customTheme.surface } : {}),
        ...(customTheme.text ? { textPrimary: customTheme.text, textBody: customTheme.text } : {}),
        ...(flatAccent ? { accent: flatAccent } : {}),
        ...(flatAccent2 ? { accent2: flatAccent2 } : {}),
        ...c,
      },
      wechat: {
        ...base.wechat,
        ...(flatAccent ? { accent: flatAccent, accentBright: flatAccent2 || flatAccent } : {}),
        ...(customTheme.text ? { text: customTheme.text } : {}),
        ...w,
      },
    };
  }
  return THEMES[id] || THEMES["cyber-dark"];
}

export function getTheme(themeOrId, customTheme = null) {
  return resolveTheme(themeOrId, customTheme);
}
