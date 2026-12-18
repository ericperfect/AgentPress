/**
 * AgentPress Extensible Platform Registry (Pure Metadata — Zero Chrome APIs)
 *
 * Central catalog of supported content platforms. Designed for forward compatibility:
 * adding a new platform (e.g., Juejin, CSDN, X, Toutiao) requires:
 *   1. Registering its descriptor here (or via `registerPlatform()`),
 *   2. Adding its draft-only adapter under `extension/adapters/<id>.js` and binding in `adapters/registry.js`,
 *   3. Exposing its draft-only tool in `bridge/tools.go`.
 */

export const BUILT_IN_PLATFORMS = [
  {
    id: "weixin",
    draftKey: "wechat",
    name: "微信公众号",
    shortName: "公众号",
    icon: "💬",
    loginUrl: "https://mp.weixin.qq.com/",
    draftMethod: "wechat.save_draft",
    mcpTool: "wechat_save_draft",
    defaultEnabled: true,
    coverRatio: "2.35:1 (1800×766)",
    syncDescription: "含 2.35:1 封面 + 摘要 + 原创声明 + 合集 + 真内联样式",
    promptRules: [
      "篇幅建议 1500–2300 字，前 300 字直接抛痛点、结论或对比表，手机竖屏单段 ≤ 4 行。",
      "正文严禁出现 Markdown 可点击外链 `[名称](https://...)`；外部地址统一收束到文末「参考地址（纯文本）」并用反引号包裹，同时引导读者在公众号后台回复关键词获取链接。",
      "提供 ≤54 字的微信转发卡片摘要（digest）与建议合集（collection）。",
    ],
  },
  {
    id: "zhihu",
    draftKey: "zhihu",
    name: "知乎专栏",
    shortName: "知乎",
    icon: "📘",
    loginUrl: "https://zhuanlan.zhihu.com/write",
    draftMethod: "zhihu.save_draft",
    mcpTool: "zhihu_save_draft",
    defaultEnabled: true,
    coverRatio: "16:9 (1600×900)",
    syncDescription: "含 16:9 封面 + 最多 3 话题 + 专栏与创作声明",
    promptRules: [
      "保留完整可点击的 GitHub / 文档外链，强化「为什么不用现有方案」「架构权衡对比表」与「适用边界/踩坑复盘」。",
      "输出最多 3 个精准知乎话题标签（topics 数组，知乎文章接口硬上限为 3 个），方便自动检索绑定。",
      "若题材为纯个人感想/随笔，可按需取消勾选知乎。",
    ],
  },
  {
    id: "xiaohongshu",
    draftKey: "xhs",
    name: "小红书图文",
    shortName: "小红书",
    icon: "📕",
    loginUrl: "https://creator.xiaohongshu.com/login",
    draftMethod: "xhs.fill_note",
    mcpTool: "xhs_fill_note",
    defaultEnabled: true,
    cardRatio: "3:4 (1080×1440)",
    syncDescription: "原生多图 target=image，注入 3:4 PNG 卡片、#话题与内容设置，填完滚至底部待人工点「暂存离开」或「发布」",
    promptRules: [
      "标题（title）严格 ≤20 字；正文（body）200–450 字（开头 2 行抓痛点 + 3–5 条要点 + 结尾 1 个真诚互动提问），附 5–8 个精准话题标签（tags 数组，不含 # 号）。",
      "标题、正文、标签与所有卡片文字均严禁出现任何网址/域名（http/https/.com/.org/.io 等）以及任何站外导流禁词（微信/公众号/vx/V信/加我/私信领/私信发/主页领/扫码/二维码/关注同名）。",
      "生成 4–6 张 3:4 竖版卡片结构（cards 数组）：第 1 张固定 `cover`，中间按内容选用 `compare` / `bullets` / `code`，末页固定 `ending`；文案可用 `<hl>高亮</hl>`、`<accent>点缀</accent>`、`<br>` 换行。",
    ],
  },
];

const _platforms = [...BUILT_IN_PLATFORMS];

export function registerPlatform(descriptor) {
  if (!descriptor || !descriptor.id) {
    throw new Error("Platform descriptor must contain an `id`");
  }
  const idx = _platforms.findIndex((p) => p.id === descriptor.id);
  if (idx >= 0) {
    _platforms[idx] = { ..._platforms[idx], ...descriptor };
  } else {
    _platforms.push(descriptor);
  }
  return _platforms[idx >= 0 ? idx : _platforms.length - 1];
}

export function listPlatforms() {
  return _platforms.map((p) => ({ ...p, promptRules: [...(p.promptRules || [])] }));
}

export function listPlatformIds() {
  return _platforms.map((p) => p.id);
}

export function getPlatform(id) {
  const key = String(id || "").toLowerCase();
  return _platforms.find((p) => p.id === key || p.draftKey === key) || null;
}

export function normalizeTargetPlatforms(input) {
  if (!Array.isArray(input) || !input.length) {
    return _platforms.filter((p) => p.defaultEnabled !== false).map((p) => p.id);
  }
  const valid = [];
  for (const raw of input) {
    const p = getPlatform(raw);
    if (p && !valid.includes(p.id)) {
      valid.push(p.id);
    } else if (typeof raw === "string" && raw.trim() && !valid.includes(raw.trim().toLowerCase())) {
      // Preserve unknown future platform IDs for forward compatibility
      valid.push(raw.trim().toLowerCase());
    }
  }
  return valid.length ? valid : listPlatformIds();
}
