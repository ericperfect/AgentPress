/**
 * WeChat Official Account (微信公众号后台 mp.weixin.qq.com) Adapter
 *
 * Uses same-origin browser session on `mp.weixin.qq.com` to support ALL rich draft fields
 * missing from generic tools:
 * - Custom inlined brand HTML + uploaded cover (`fileid`/`cdn_url`) + uploaded body images
 * - Digest / 摘要 (`digest0`)
 * - Author / 作者 (`author0`)
 * - Original declaration / 原创声明 (`copyright_type0`)
 * - Collection / 合集 (`album_info`, auto-resolved from `getalbumlist`)
 * - Comment toggle / 留言开关 (`need_open_comment0`, `only_fans_can_comment0`)
 * - Original link / 阅读原文 (`sourceurl0`)
 * - Keyword Auto-Reply configuration (`wechat_set_keyword_reply`, 半匹配 / 全匹配)
 *
 * Security boundary: WeChat final "发表/群发" enforces mobile QR code scan by Tencent;
 * AgentPress saves 100% of fields to draft and provides `openEditor()` for 2-second QR review.
 */

import { closeTabQuietly, createError, findOrOpenTab, runInMainWorld } from "./common.js";

const WECHAT_MP_URL = "https://mp.weixin.qq.com/";

export async function checkAuth() {
  try {
    const resp = await fetch(WECHAT_MP_URL, {
      credentials: "include",
      redirect: "follow",
    });
    const finalUrl = resp.url || "";
    const tokenMatch = finalUrl.match(/[?&]token=(\d+)/);
    if (!tokenMatch) {
      return {
        platform: "weixin",
        isAuthenticated: false,
        username: "",
        loginUrl: WECHAT_MP_URL,
      };
    }
    const token = tokenMatch[1];
    const html = await resp.text();
    const nickMatch =
      html.match(/nick_name\s*[:=]\s*["']([^"']+)["']/) ||
      html.match(/<span[^>]*class="[^"]*weui-desktop-account__nickname[^"]*"[^>]*>([^<]+)<\/span>/);
    const username = nickMatch ? nickMatch[1].trim() : "已登录公众号";
    return {
      platform: "weixin",
      isAuthenticated: true,
      username,
      token,
      loginUrl: WECHAT_MP_URL,
    };
  } catch (err) {
    return {
      platform: "weixin",
      isAuthenticated: false,
      username: "",
      error: String(err?.message || err),
      loginUrl: WECHAT_MP_URL,
    };
  }
}

async function wechatPageListOptionsWorker(token) {
  const collections = [];
  const seenIds = new Set();
  const diagnostics = [];

  const addItem = (idRaw, titleRaw, countRaw = 0) => {
    const id = String(idRaw || "").trim();
    const title = String(titleRaw || "").trim();
    if (!title || title.length > 60) return;
    const key = id || title;
    if (seenIds.has(key)) return;
    seenIds.add(key);
    collections.push({
      albumId: id,
      title,
      articleCount: Number(countRaw || 0),
    });
  };

  const scanObj = (node, depth = 0) => {
    if (!node || depth > 7) return;
    if (typeof node === "string") {
      const trimmed = node.trim();
      if (
        (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
        (trimmed.startsWith("[") && trimmed.endsWith("]"))
      ) {
        try {
          scanObj(JSON.parse(trimmed), depth + 1);
        } catch {
          // not nested JSON
        }
      }
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) scanObj(item, depth + 1);
      return;
    }
    if (typeof node === "object") {
      // Explicit album info arrays
      for (const key of [
        "appmsg_album_infos",
        "appmsg_album_info",
        "album_list",
        "album_infos",
        "appmsg_album_list",
        "albums",
        "tag_list",
        "list",
      ]) {
        if (Array.isArray(node[key])) {
          for (const item of node[key]) {
            if (item && typeof item === "object") {
              const cid = item.album_id || item.appmsg_album_id || item.tag_id || (key !== "list" || item.album_type !== undefined || item.appmsg_count !== undefined || item.article_count !== undefined || item.is_paid !== undefined ? item.id : "");
              const ctitle = item.title || item.name || item.album_name || item.tag_name;
              if (cid && ctitle) {
                addItem(cid, ctitle, item.appmsg_count || item.count || item.article_count);
              }
            }
          }
        }
      }
      // Single album object pattern
      if ((node.album_id || node.appmsg_album_id) && (node.title || node.name || node.album_name)) {
        addItem(
          node.album_id || node.appmsg_album_id,
          node.title || node.name || node.album_name,
          node.appmsg_count || node.count
        );
      }
      for (const [k, v] of Object.entries(node)) {
        if (k === "content" || k === "html" || k === "digest") continue;
        if (v && (typeof v === "object" || (typeof v === "string" && (k.includes("publish") || k.includes("album") || k.includes("info"))))) {
          scanObj(v, depth + 1);
        }
      }
    }
  };

  const tryJsonEndpoint = async (label, pathAndQuery) => {
    try {
      const resp = await fetch(`https://mp.weixin.qq.com${pathAndQuery}`, {
        credentials: "include",
        headers: { "x-requested-with": "XMLHttpRequest" },
      });
      const text = await resp.text();
      if (!text.trim().startsWith("{")) {
        diagnostics.push({ label, status: resp.status, nonJson: true });
        return null;
      }
      const json = JSON.parse(text);
      const ret = json?.base_resp?.ret;
      diagnostics.push({
        label,
        status: resp.status,
        ret,
        keys: Object.keys(json || {}).slice(0, 10),
      });
      if (ret === 0 || ret === undefined) {
        scanObj(json, 0);
      }
      return json;
    } catch (err) {
      diagnostics.push({ label, error: String(err?.message || err) });
      return null;
    }
  };

  const t = encodeURIComponent(token);

  // 1. Real WeChat MP album manager endpoint (discovered from mp.weixin.qq.com sidebar: /cgi-bin/appmsgalbummgr)
  const jsonEndpoints = [
    ["appmsgalbummgr:list", `/cgi-bin/appmsgalbummgr?action=list&begin=0&count=50&token=${t}&lang=zh_CN&f=json&ajax=1`],
    ["appmsgalbummgr:list:simple", `/cgi-bin/appmsgalbummgr?action=list&token=${t}&lang=zh_CN&f=json&ajax=1`],
    ["appmsgalbummgr:get_list", `/cgi-bin/appmsgalbummgr?action=get_album_list&begin=0&count=50&token=${t}&lang=zh_CN&f=json&ajax=1`],
    // 2. Published articles list fallback (carries exact `appmsg_album_infos: [{ id, title }]`)
    ["appmsgpublish:list", `/cgi-bin/appmsgpublish?sub=list&begin=0&count=20&token=${t}&lang=zh_CN&f=json&ajax=1`],
  ];

  for (const [label, path] of jsonEndpoints) {
    await tryJsonEndpoint(label, path);
    if (collections.length > 0) break;
  }

  // 3. Fallback: fetch the actual /cgi-bin/appmsgalbummgr?action=list HTML page and parse embedded cgiData
  let htmlHint = "";
  if (!collections.length) {
    try {
      const pageResp = await fetch(
        `https://mp.weixin.qq.com/cgi-bin/appmsgalbummgr?action=list&token=${t}&lang=zh_CN`,
        { credentials: "include" }
      );
      if (pageResp.ok) {
        const rawHtml = await pageResp.text();
        const html = rawHtml
          .replace(/\\x22/g, '"')
          .replace(/\\x27/g, "'")
          .replace(/&quot;/g, '"');
        const patterns = [
          /["']?(?:album_id|appmsg_album_id|id)["']?\s*:\s*["']?(\d{6,})["']?[^{}]{0,260}["']?(?:title|name|album_name)["']?\s*:\s*["']([^"'\n]{1,60})["']/g,
          /["']?(?:title|name|album_name)["']?\s*:\s*["']([^"'\n]{1,60})["'][^{}]{0,260}["']?(?:album_id|appmsg_album_id|id)["']?\s*:\s*["']?(\d{6,})["']?/g,
        ];
        for (const m of html.matchAll(patterns[0])) addItem(m[1], m[2]);
        for (const m of html.matchAll(patterns[1])) addItem(m[2], m[1]);
        if (!collections.length) {
          const cgiMatch = html.match(/cgiData\s*=\s*\{[\s\S]{0,600}/);
          htmlHint = cgiMatch ? cgiMatch[0].replace(/token["']?\s*[:=]\s*["']?\d+["']?/g, "token:***") : `htmlLen=${html.length}`;
        }
      }
    } catch {
      // ignore html fallback error
    }
  }

  return {
    collections,
    ...(collections.length === 0 ? { diagnostics, htmlHint } : {}),
  };
}

export async function listOptions() {
  const auth = await checkAuth();
  if (!auth.isAuthenticated) {
    throw createError("AUTH_REQUIRED", "微信公众号未登录或 Cookie 已过期，请重新扫码登录。", WECHAT_MP_URL);
  }

  const homeUrl = `https://mp.weixin.qq.com/cgi-bin/home?t=home/index&lang=zh_CN&token=${auth.token}`;
  const { tab, created } = await findOrOpenTab("https://mp.weixin.qq.com/*", homeUrl, {
    active: false,
  });

  try {
    const res = await runInMainWorld(tab.id, wechatPageListOptionsWorker, [auth.token]);
    return {
      username: auth.username,
      token: auth.token,
      collections: res?.collections || [],
      ...(res?.diagnostics ? { diagnostics: res.diagnostics, htmlHint: res.htmlHint || "" } : {}),
    };
  } finally {
    if (created) {
      await closeTabQuietly(tab.id);
    }
  }
}

/**
 * Executed in mp.weixin.qq.com MAIN world for genuine same-origin session & wx.commonData ticket.
 */
async function wechatPageSaveDraftWorker(payload) {
  function base64ToBlob(b64, mimeType) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mimeType || "image/png" });
  }

  const token = payload.token || (window.wx?.commonData?.data?.t) || "";
  const ticket = window.wx?.commonData?.data?.ticket || "";
  const userName = window.wx?.commonData?.data?.user_name || "";
  const svrTime = window.wx?.commonData?.data?.time || Math.floor(Date.now() / 1000);

  async function uploadMaterial(imgObj, scene = 1) {
    const blob = base64ToBlob(imgObj.base64, imgObj.mimeType);
    const form = new FormData();
    form.append("id", "WU_FILE_0");
    form.append("name", imgObj.name || "image.png");
    form.append("type", blob.type);
    form.append("size", String(blob.size));
    form.append("file", blob, imgObj.name || "image.png");

    const url =
      `https://mp.weixin.qq.com/cgi-bin/filetransfer?action=upload_material&f=json` +
      `&scene=${scene}&writetype=doublewrite&groupid=1` +
      `&ticket_id=${encodeURIComponent(userName)}&ticket=${encodeURIComponent(ticket)}` +
      `&svr_time=${encodeURIComponent(svrTime)}&token=${encodeURIComponent(token)}&lang=zh_CN`;

    const resp = await fetch(url, { method: "POST", credentials: "include", body: form });
    if (!resp.ok) throw new Error(`上传素材失败 (${imgObj.name}): HTTP ${resp.status}`);
    const data = await resp.json();
    if (!data.content && !data.cdn_url) {
      throw new Error(`上传素材返回异常 (${imgObj.name}): ${JSON.stringify(data).slice(0, 180)}`);
    }
    return {
      fileId: String(data.content || ""),
      cdnUrl: data.cdn_url || "",
    };
  }

  async function uploadBodyImage(imgObj) {
    const blob = base64ToBlob(imgObj.base64, imgObj.mimeType);
    const form = new FormData();
    form.append("type", blob.type);
    form.append("id", "WU_FILE_0");
    form.append("name", imgObj.name || "diagram.png");
    form.append("size", String(blob.size));
    form.append("file", blob, imgObj.name || "diagram.png");

    const url =
      `https://mp.weixin.qq.com/cgi-bin/uploadimg2cdn?action=upload_avatar` +
      `&t=ajax-editor-upload-img&token=${encodeURIComponent(token)}&lang=zh_CN`;
    const resp = await fetch(url, { method: "POST", credentials: "include", body: form });
    if (resp.ok) {
      const data = await resp.json();
      if (data.url) return data.url;
    }
    // Fallback to material upload
    const mat = await uploadMaterial(imgObj, 8);
    return mat.cdnUrl;
  }

  try {
    const warnings = [];
    let contentHtml = payload.contentHtml || "";

    // 1. Upload body images
    let uploadedBodyImages = 0;
    for (const img of payload.images || []) {
      try {
        const remoteUrl = await uploadBodyImage(img);
        if (remoteUrl) {
          contentHtml = contentHtml.split(img.placeholder).join(remoteUrl);
          uploadedBodyImages++;
        }
      } catch (e) {
        warnings.push(String(e?.message || e));
      }
    }

    // 2. Upload 2.35:1 cover image
    let coverFileId = "";
    let coverCdnUrl = "";
    if (payload.cover?.base64) {
      try {
        const uploaded = await uploadMaterial(payload.cover, 1);
        coverFileId = uploaded.fileId;
        coverCdnUrl = uploaded.cdnUrl;
      } catch (e) {
        warnings.push(`封面上传失败：${e?.message || e}`);
      }
    }

    // 3. Build operate_appmsg form payload conforming to WeChat MP web editor spec
    const form = new URLSearchParams();
    form.set("token", token);
    form.set("lang", "zh_CN");
    form.set("f", "json");
    form.set("ajax", "1");
    form.set("random", String(Math.random()));
    form.set("AppMsgId", payload.appMsgId || "");
    form.set("count", "1");
    form.set("data_seq", "0");
    form.set("operate_from", "Chrome");
    form.set("isnew", "0");
    form.set("writerid0", "0");
    form.set("is_video_recommend0", "-1");
    form.set("title0", payload.title || "");
    form.set("author0", payload.author || "");
    form.set("digest0", payload.digest || "");
    form.set("content0", contentHtml);
    form.set("fileid0", coverFileId);
    form.set("cdn_url0", coverCdnUrl);
    form.set("cdn_235_1_url0", coverCdnUrl);
    form.set("cdn_1_1_url0", "");
    form.set("cdn_url_back0", coverCdnUrl);
    form.set("show_cover_pic0", "0");
    form.set("sourceurl0", payload.sourceUrl || "");
    form.set("need_open_comment0", payload.openComment === false ? "0" : "1");
    form.set("only_fans_can_comment0", payload.onlyFansComment ? "1" : "0");
    form.set("copyright_type0", payload.original ? "1" : "0");
    form.set("can_reward0", payload.original && payload.canReward ? "1" : "0");
    form.set("auto_gen_digest0", payload.digest ? "0" : "1");
    form.set("fee0", "0");
    form.set("is_share_copyright0", "0");
    form.set("share_page_type0", "0");
    form.set("share_imageinfo0", '{"list":[]}');
    form.set("dot0", "{}");
    form.set("categories_list0", "[]");
    if (payload.claimSourceType) {
      form.set("claim_source_type0", String(payload.claimSourceType));
    }
    if (typeof payload.platformRecommend === "boolean") {
      form.set("is_recommend0", payload.platformRecommend ? "1" : "0");
    }
    if (payload.collectionObj?.albumId) {
      form.set(
        "appmsg_album_info0",
        JSON.stringify({
          appmsg_album_infos: [
            {
              id: payload.collectionObj.albumId,
              title: payload.collectionObj.title,
            },
          ],
        })
      );
    }

    const saveUrl =
      `https://mp.weixin.qq.com/cgi-bin/operate_appmsg?t=ajax-response` +
      `&sub=${payload.appMsgId ? "update" : "create"}&type=77&token=${encodeURIComponent(token)}&lang=zh_CN`;

    const saveResp = await fetch(saveUrl, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/x-www-form-urlencoded; charset=UTF-8" },
      body: form.toString(),
    });
    const saveJson = await saveResp.json();
    const ret = saveJson?.base_resp?.ret;
    if (ret !== 0) {
      const wxErrorMap = {
        [-6]: "触发安全验证码，请在公众号后台手动保存",
        [-8]: "触发安全验证码，请在公众号后台手动保存",
        [-99]: "正文内容超出字数限制",
        [200003]: "微信公众号登录态超时，请重新扫码登录",
        [200004]: "微信拒绝请求来源（200004），请刷新公众号后台页后重试",
        [412]: "正文包含微信不允许的外链",
        [64507]: "正文不能包含非微信域名外链",
        [64562]: "请勿在正文插入非微信域名链接",
        [64702]: "标题超出 64 字限制",
        [64703]: "摘要超出 120 字限制",
        [64705]: "正文超出字数限制",
        [10806]: "正文命中平台合规拦截，请检查措辞",
      };
      const friendly = wxErrorMap[ret] || saveJson?.base_resp?.err_msg || JSON.stringify(saveJson).slice(0, 180);
      return {
        __agentpressError: true,
        code: "WECHAT_SAVE_DRAFT_FAILED",
        message: `公众号保存草稿失败 (ret=${ret}): ${friendly}`,
      };
    }

    const appMsgId = String(saveJson.appMsgId || payload.appMsgId || "");
    const editUrl =
      `https://mp.weixin.qq.com/cgi-bin/appmsg?t=media/appmsg_edit&action=edit&type=77` +
      `&appmsgid=${encodeURIComponent(appMsgId)}&token=${encodeURIComponent(token)}&lang=zh_CN`;

    // 4. Read-back verification directly from WeChat MP's saved draft list/editor data
    let verified = null;
    try {
      const listResp = await fetch(
        `https://mp.weixin.qq.com/cgi-bin/appmsg?action=list_ex&type=77&begin=0&count=5&token=${encodeURIComponent(token)}&lang=zh_CN&f=json&ajax=1`,
        { credentials: "include", headers: { "x-requested-with": "XMLHttpRequest" } }
      );
      const listText = await listResp.text();
      if (listText.trim().startsWith("{")) {
        const lj = JSON.parse(listText);
        const list = lj?.app_msg_list || lj?.item || [];
        const matched = list.find((it) => String(it.appmsgid || it.aid || "").startsWith(appMsgId)) || list[0];
        if (matched) {
          verified = {
            title: matched.title || "",
            digest: matched.digest || "",
            hasCover: Boolean(matched.cover || matched.fileid),
            copyright_type: matched.copyright_type,
            albums: (matched.appmsg_album_infos || []).map((a) => a.title || a.id),
          };
        }
      }
      if (!verified) {
        const htmlResp = await fetch(editUrl, { credentials: "include" });
        if (htmlResp.ok) {
          const raw = (await htmlResp.text()).replace(/\\x22/g, '"').replace(/&quot;/g, '"');
          const pick = (key) => {
            const m = raw.match(new RegExp(`"${key}"\\s*:\\s*"?([^",}]+)"?`));
            return m ? m[1] : undefined;
          };
          verified = {
            copyright_type: pick("copyright_type"),
            can_reward: pick("can_reward"),
            need_open_comment: pick("need_open_comment"),
            only_fans_can_comment: pick("only_fans_can_comment"),
            claim_source_type: pick("claim_source_type"),
            is_recommend: pick("is_recommend"),
            hasAlbumInHtml: payload.collectionObj?.title ? raw.includes(payload.collectionObj.title) : false,
          };
        }
      }
    } catch {
      // non-fatal
    }

    return {
      platform: "weixin",
      action: "draft",
      appMsgId,
      editUrl,
      coverUploaded: Boolean(coverFileId),
      uploadedBodyImages,
      digestSet: Boolean(payload.digest),
      originalRequested: Boolean(payload.original),
      collectionMatched: payload.collectionObj?.title || "",
      verified,
      warnings,
      note: "微信公众号最终发表强制要求微信手机扫码确认，请打开 editUrl 复核后扫码发表。",
    };
  } catch (err) {
    return {
      __agentpressError: true,
      code: "WECHAT_SYNC_ERROR",
      message: String(err?.message || err),
    };
  }
}

export async function saveDraft(params) {
  const auth = await checkAuth();
  if (!auth.isAuthenticated) {
    throw createError("AUTH_REQUIRED", "微信公众号未登录或 Cookie 已过期，请重新扫码登录。", WECHAT_MP_URL);
  }

  let collectionObj = null;
  if (params.collection) {
    const opts = await listOptions();
    collectionObj =
      (opts.collections || []).find((c) => c.title === params.collection) || null;
  }

  const homeUrl = `https://mp.weixin.qq.com/cgi-bin/home?t=home/index&lang=zh_CN&token=${auth.token}`;
  const { tab, created } = await findOrOpenTab("https://mp.weixin.qq.com/*", homeUrl, {
    active: false,
  });

  try {
    return await runInMainWorld(tab.id, wechatPageSaveDraftWorker, [
      {
        token: auth.token,
        appMsgId: params.app_msg_id || "",
        title: params.title || "",
        author: params.author || "",
        digest: params.digest || "",
        contentHtml: params.content_html || "",
        cover: params.cover || null,
        images: params.images || [],
        sourceUrl: params.source_url || "",
        original: params.original !== false,
        openComment: params.open_comment !== false,
        onlyFansComment: Boolean(params.only_fans_comment),
        canReward: Boolean(params.can_reward),
        claimSourceType: String(params.claim_source_type || ""),
        platformRecommend: params.platform_recommend !== false,
        collectionObj,
      },
    ]);
  } finally {
    if (created) {
      await closeTabQuietly(tab.id);
    }
  }
}

/**
 * Configure a WeChat Official Account keyword auto-reply rule (半匹配/全匹配).
 */
export async function setKeywordReply(params) {
  const auth = await checkAuth();
  if (!auth.isAuthenticated) {
    throw createError("AUTH_REQUIRED", "微信公众号未登录或 Cookie 已过期。", WECHAT_MP_URL);
  }

  const keyword = String(params.keyword || "").trim();
  const replyText = String(params.reply_text || "").trim();
  const ruleName = String(params.rule_name || `AgentPress-${keyword}`).trim();
  const matchMode = params.exact_match ? 1 : 0; // 0 = 半匹配 (default), 1 = 全匹配

  if (!keyword || !replyText) {
    throw createError("INVALID_PARAMS", "keyword 和 reply_text 不能为空");
  }

  const replyPageUrl = `https://mp.weixin.qq.com/cgi-bin/autoreply?t=ivr/reply&action=smartreply&token=${auth.token}&lang=zh_CN`;
  const { tab, created } = await findOrOpenTab("https://mp.weixin.qq.com/*", replyPageUrl, {
    active: false,
  });

  try {
    const res = await runInMainWorld(
      tab.id,
      async ({ token, keyword: kw, replyText: text, ruleName: name, matchMode: mode }) => {
        try {
          const form = new URLSearchParams();
          form.set("token", token);
          form.set("lang", "zh_CN");
          form.set("f", "json");
          form.set("ajax", "1");
          form.set("type", "smartreply");
          form.set("rule_name", name);
          form.set(
            "keyword_list",
            JSON.stringify([{ content: kw, match_mode: mode, type: 1 }])
          );
          form.set(
            "reply_list",
            JSON.stringify([{ content: text, type: 1 }])
          );
          form.set("reply_all", "0");

          const resp = await fetch(
            `https://mp.weixin.qq.com/cgi-bin/autoreply?action=save_rule&token=${encodeURIComponent(token)}&lang=zh_CN&f=json`,
            {
              method: "POST",
              credentials: "include",
              headers: { "content-type": "application/x-www-form-urlencoded; charset=UTF-8" },
              body: form.toString(),
            }
          );
          const data = await resp.json();
          if (data?.base_resp?.ret === 0) {
            return {
              ok: true,
              ruleName: name,
              keyword: kw,
              matchMode: mode === 0 ? "半匹配" : "全匹配",
              replyPageUrl: `https://mp.weixin.qq.com/cgi-bin/autoreply?t=ivr/reply&action=smartreply&token=${token}&lang=zh_CN`,
            };
          }
          return {
            ok: false,
            ret: data?.base_resp?.ret,
            errMsg: data?.base_resp?.err_msg || "后台接口需人工页面保存",
            replyPageUrl: `https://mp.weixin.qq.com/cgi-bin/autoreply?t=ivr/reply&action=smartreply&token=${token}&lang=zh_CN`,
          };
        } catch (err) {
          return {
            ok: false,
            errMsg: String(err?.message || err),
            replyPageUrl: `https://mp.weixin.qq.com/cgi-bin/autoreply?t=ivr/reply&action=smartreply&token=${token}&lang=zh_CN`,
          };
        }
      },
      [{ token: auth.token, keyword, replyText, ruleName, matchMode }]
    );

    if (!res.ok) {
      // Fallback: open the keyword reply settings tab so user can confirm in 10 seconds
      await chrome.tabs.create({ url: res.replyPageUrl, active: true });
      return {
        platform: "weixin",
        saved: false,
        fallbackOpened: true,
        keyword,
        matchMode: matchMode === 0 ? "半匹配" : "全匹配",
        replyPageUrl: res.replyPageUrl,
        note: `自动接口返回 (${res.errMsg})，已为你直接打开公众号关键词回复后台页。`,
      };
    }

    return {
      platform: "weixin",
      saved: true,
      ...res,
    };
  } finally {
    if (created) {
      await closeTabQuietly(tab.id);
    }
  }
}

export async function openEditor(params) {
  const auth = await checkAuth();
  if (!auth.isAuthenticated) {
    throw createError("AUTH_REQUIRED", "微信公众号未登录。", WECHAT_MP_URL);
  }
  const appMsgId = String(params.app_msg_id || "").trim();
  const url = appMsgId
    ? `https://mp.weixin.qq.com/cgi-bin/appmsg?t=media/appmsg_edit&action=edit&type=77&appmsgid=${encodeURIComponent(appMsgId)}&token=${encodeURIComponent(auth.token)}&lang=zh_CN`
    : `https://mp.weixin.qq.com/cgi-bin/appmsg?begin=0&count=10&type=77&action=list_card&token=${encodeURIComponent(auth.token)}&lang=zh_CN`;

  const tab = await chrome.tabs.create({ url, active: true });
  return {
    platform: "weixin",
    opened: true,
    tabId: tab.id,
    url,
  };
}
