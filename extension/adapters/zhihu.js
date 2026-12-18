/**
 * Zhihu (知乎专栏) Adapter
 *
 * Uses same-origin browser API calls inside a `zhuanlan.zhihu.com` tab MAIN world
 * so Origin, Referer, Cookie, and `_xsrf` headers are 100% authentic.
 *
 * Completes ALL draft options missing from generic tools (100% draft-only):
 * - Upload 16:9 cover image (`titleImage`)
 * - Upload embedded body images
 * - Search & bind up to 3 topics (`POST /api/articles/{id}/topics`)
 * - Record/suggest target column (`column`) + creation disclaimer (`disclaimer`)
 * - Save draft ONLY (human reviews and clicks publish in Zhihu UI)
 */

import { closeTabQuietly, createError, findOrOpenTab, runInMainWorld, sleep } from "./common.js";

const ZHIHU_WRITE_URL = "https://zhuanlan.zhihu.com/write";

export async function checkAuth() {
  try {
    const resp = await fetch("https://www.zhihu.com/api/v4/me", {
      credentials: "include",
    });
    if (!resp.ok) {
      return { platform: "zhihu", isAuthenticated: false, username: "", loginUrl: ZHIHU_WRITE_URL };
    }
    const me = await resp.json();
    const ok = Boolean(me && (me.id || me.uid || me.url_token));
    return {
      platform: "zhihu",
      isAuthenticated: ok,
      username: me.name || "",
      urlToken: me.url_token || "",
      loginUrl: ZHIHU_WRITE_URL,
    };
  } catch (err) {
    return {
      platform: "zhihu",
      isAuthenticated: false,
      username: "",
      error: String(err?.message || err),
      loginUrl: ZHIHU_WRITE_URL,
    };
  }
}

export async function listOptions() {
  const auth = await checkAuth();
  if (!auth.isAuthenticated) {
    throw createError("AUTH_REQUIRED", "知乎未登录，请先在 Chrome 登录知乎。", ZHIHU_WRITE_URL);
  }
  const columns = [];
  const seenIds = new Set();
  const addColumns = (list) => {
    for (const item of Array.isArray(list) ? list : []) {
      const col = item.column || item;
      const id = String(col?.id || col?.slug || "");
      const title = String(col?.title || col?.name || "").trim();
      if (!title || seenIds.has(id || title)) continue;
      seenIds.add(id || title);
      columns.push({ id, title, url: col?.url || "" });
    }
  };

  // 1. User's own created columns (primary)
  // 2. Columns user has contributed to
  // 3. Zhuanlan legacy /me/columns endpoint
  const endpoints = [
    `https://www.zhihu.com/api/v4/members/${encodeURIComponent(auth.urlToken)}/columns?limit=50&offset=0`,
    `https://www.zhihu.com/api/v4/members/${encodeURIComponent(auth.urlToken)}/column-contributions?limit=50&offset=0`,
    "https://zhuanlan.zhihu.com/api/me/columns",
  ];

  for (const url of endpoints) {
    try {
      const resp = await fetch(url, { credentials: "include" });
      if (!resp.ok) continue;
      const json = await resp.json();
      addColumns(Array.isArray(json) ? json : json?.data || []);
    } catch {
      // try next endpoint
    }
  }

  return {
    username: auth.username,
    urlToken: auth.urlToken,
    columns,
  };
}

/**
 * Executed in zhuanlan.zhihu.com MAIN world for genuine same-origin headers.
 */
async function zhihuPageSyncWorker(payload) {
  function readCookie(name) {
    const m = document.cookie.match(new RegExp("(?:^|;\\s*)" + name + "=([^;]*)"));
    return m ? decodeURIComponent(m[1]) : "";
  }

  const xsrf = readCookie("_xsrf");
  const baseHeaders = {
    "x-requested-with": "fetch",
    ...(xsrf ? { "x-xsrftoken": xsrf } : {}),
  };

  try {
    const warnings = [...(payload.preWarnings || [])];
    const htmlContent = payload.contentHtml || "";
    const uploadedBodyImages = Number(payload.uploadedBodyImages || 0);
    const titleImage = payload.titleImage || "";

    // 1. Create draft (empty content first, then PATCH full metadata + content per Zhihu Draft.js norm)
    const createResp = await fetch("https://zhuanlan.zhihu.com/api/articles/drafts", {
      method: "POST",
      credentials: "include",
      headers: { ...baseHeaders, "content-type": "application/json" },
      body: JSON.stringify({
        title: payload.title || "",
        content: "",
        delta_time: 0,
      }),
    });
    if (!createResp.ok) {
      return {
        __agentpressError: true,
        code: "ZHIHU_CREATE_DRAFT_FAILED",
        message: `知乎创建草稿失败：HTTP ${createResp.status}`,
      };
    }
    const created = await createResp.json();
    const articleId = created.id;

    // 4. Patch draft with full metadata (titleImage cover, column, comment permission, disclaimer, question, schedule)
    const disclaimerVal =
      payload.disclaimerType === "ai_generated" ? "ai_creation" : payload.disclaimerType || "";
    const patchBody = {
      title: payload.title || "",
      content: htmlContent,
      ...(titleImage ? { titleImage, isTitleImageFullScreen: false } : {}),
      ...(payload.columnObj?.slug ? { column: { slug: payload.columnObj.slug } } : {}),
      ...(payload.commentPermission ? { commentPermission: payload.commentPermission } : {}),
      ...(disclaimerVal
        ? { disclaimer_type: disclaimerVal, disclaimer_status: "open" }
        : { disclaimer_type: "none", disclaimer_status: "close" }),
      ...(payload.questionId ? { question_id: String(payload.questionId) } : {}),
    };
    if (payload.scheduleTime) {
      const ts = Math.floor(new Date(payload.scheduleTime).getTime() / 1000);
      if (!Number.isNaN(ts) && ts > Math.floor(Date.now() / 1000)) {
        patchBody.publish_at = ts;
      }
    }
    const patchResp = await fetch(`https://zhuanlan.zhihu.com/api/articles/${articleId}/draft`, {
      method: "PATCH",
      credentials: "include",
      headers: { ...baseHeaders, "content-type": "application/json" },
      body: JSON.stringify(patchBody),
    });
    if (!patchResp.ok) {
      warnings.push(`知乎草稿更新封面/选项返回 HTTP ${patchResp.status}`);
    }

    // 5. Bind up to 3 pre-resolved topics (Zhihu enforces a hard max of 3 topics per article)
    const boundTopics = [];
    const topicBindErrors = [];
    const resolvedTopics = Array.isArray(payload.resolvedTopics) ? payload.resolvedTopics : [];
    for (const item of resolvedTopics.slice(0, 3)) {
      try {
        let tid = String(item.id || "").trim();
        let tname = item.name || "";
        if (!tid && tname) {
          const sResp = await fetch(
            `https://zhuanlan.zhihu.com/api/autocomplete/topics?q=${encodeURIComponent(tname)}`,
            { credentials: "include", headers: baseHeaders }
          );
          if (sResp.ok) {
            const sJson = await sResp.json();
            const list = Array.isArray(sJson) ? sJson : sJson?.data || [];
            const matched = list.find((t) => (t.name || t.title) === tname) || list[0];
            if (matched?.id) {
              tid = String(matched.id);
              tname = matched.name || matched.title || tname;
            }
          }
        }
        if (!tid) {
          topicBindErrors.push(`${tname}: 未查到话题ID`);
          continue;
        }
        const bindResp = await fetch(
          `https://zhuanlan.zhihu.com/api/articles/${articleId}/topics`,
          {
            method: "POST",
            credentials: "include",
            headers: { ...baseHeaders, "content-type": "application/json" },
            body: JSON.stringify({ id: tid }),
          }
        );
        if (bindResp.ok) {
          boundTopics.push({ id: tid, name: tname });
        } else {
          topicBindErrors.push(`${tname}(${tid}): HTTP ${bindResp.status}`);
        }
      } catch (e) {
        topicBindErrors.push(`${item.name || ""}: ${e?.message || e}`);
      }
    }
    if (topicBindErrors.length) {
      warnings.push(`部分话题绑定未成功：${topicBindErrors.join("; ")}`);
    }

    // 6. Read-back verification directly from Zhihu's saved draft API
    let verified = null;
    try {
      const vResp = await fetch(`https://zhuanlan.zhihu.com/api/articles/${articleId}/draft`, {
        credentials: "include",
        headers: baseHeaders,
      });
      if (vResp.ok) {
        const d = await vResp.json();
        verified = {
          title: d.title || "",
          hasCover: Boolean(d.titleImage || d.title_image || d.image_url),
          coverUrl: d.titleImage || d.title_image || d.image_url || "",
          hasTable: String(d.content || "").includes("<table"),
          column: d.column?.title || d.column?.slug || "",
          disclaimer_type: d.disclaimer_type || d.disclaimer?.type || "",
          disclaimer_status: d.disclaimer_status || d.disclaimer?.status || "",
          commentPermission: d.commentPermission || d.comment_permission || "",
          publish_at: d.publish_at || d.scheduled_time || 0,
          topicsCount: Array.isArray(d.topics) ? d.topics.length : 0,
          topicNames: Array.isArray(d.topics) ? d.topics.map((t) => t.name || t.title) : [],
          draftKeys: Object.keys(d || {}).slice(0, 30),
        };
      }
    } catch {
      // non-fatal
    }

    const editUrl = `https://zhuanlan.zhihu.com/p/${articleId}/edit`;

    return {
      platform: "zhihu",
      action: "draft",
      articleId: String(articleId),
      editUrl,
      coverUploaded: Boolean(titleImage),
      titleImage,
      uploadedBodyImages,
      boundTopics,
      columnMatched: payload.columnObj?.title || "",
      verified,
      warnings,
      note: "已完整保存至知乎草稿箱（含封面与话题），请打开 editUrl 确认后亲手点击发布。",
    };
  } catch (err) {
    return {
      __agentpressError: true,
      code: "ZHIHU_SYNC_ERROR",
      message: String(err?.message || err),
    };
  }
}

async function resolveZhihuTopicId(topicName) {
  const q = String(topicName || "").trim();
  if (!q) return { id: "", name: "" };

  // 1. Classic www.zhihu.com/autocomplete (works across subdomains via extension host_permissions)
  try {
    const resp = await fetch(
      `https://www.zhihu.com/autocomplete?token=${encodeURIComponent(q)}&max_matches=10&use_similar=0`,
      { credentials: "include" }
    );
    if (resp.ok) {
      const json = await resp.json();
      const rows = Array.isArray(json) && Array.isArray(json[0]) ? json[0] : [];
      const topics = rows
        .filter((r) => Array.isArray(r) && r[0] === "topic" && r[2])
        .map((r) => ({ name: String(r[1] || ""), id: String(r[2] || "") }));
      const exact = topics.find((t) => t.name === q) || topics[0];
      if (exact?.id) return exact;
    }
  } catch {
    // try next
  }

  // 2. Fallback: zhuanlan & v4 topic search endpoints
  const fallbackUrls = [
    `https://www.zhihu.com/api/v4/topics/search?q=${encodeURIComponent(q)}&limit=10`,
    `https://zhuanlan.zhihu.com/api/autocomplete/topics?q=${encodeURIComponent(q)}`,
  ];
  for (const url of fallbackUrls) {
    try {
      const resp = await fetch(url, { credentials: "include" });
      if (!resp.ok) continue;
      const json = await resp.json();
      const list = Array.isArray(json) ? json : json?.data || [];
      const matched = list.find((t) => (t.name || t.title) === q) || list[0];
      if (matched?.id) {
        return { id: String(matched.id), name: matched.name || matched.title || q };
      }
    } catch {
      // try next
    }
  }
  return { id: "", name: q };
}

// Pure JS RFC 1321 MD5 (zero dependencies) for Zhihu `/api/images` image_hash handshake
function md5Hex(bytes) {
  const s = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const K = new Uint32Array(64);
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296);

  const origLen = bytes.length;
  const bitLen = origLen * 8;
  const padLen = ((56 - ((origLen + 1) % 64)) + 64) % 64;
  const buf = new Uint8Array(origLen + 1 + padLen + 8);
  buf.set(bytes);
  buf[origLen] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(buf.length - 8, bitLen >>> 0, true);
  dv.setUint32(buf.length - 4, Math.floor(bitLen / 4294967296) >>> 0, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let off = 0; off < buf.length; off += 64) {
    const M = new Uint32Array(16);
    for (let j = 0; j < 16; j++) M[j] = dv.getUint32(off + j * 4, true);

    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;
    for (let i = 0; i < 64; i++) {
      let F;
      let g;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      const tmp = D;
      D = C;
      C = B;
      const sum = (A + F + K[i] + M[g]) >>> 0;
      const rot = ((sum << s[i]) | (sum >>> (32 - s[i]))) >>> 0;
      B = (B + rot) >>> 0;
      A = tmp;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new Uint8Array(16);
  const odv = new DataView(out.buffer);
  odv.setUint32(0, a0, true);
  odv.setUint32(4, b0, true);
  odv.setUint32(8, c0, true);
  odv.setUint32(12, d0, true);
  return Array.from(out)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacSha1Base64(keyStr, msgStr) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(keyStr),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msgStr));
  let bin = "";
  for (const b of new Uint8Array(sig)) bin += String.fromCharCode(b);
  return btoa(bin);
}

function base64ToUint8Array(b64) {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

async function waitForZhihuImageReady(imageId) {
  for (let i = 0; i < 10; i++) {
    const resp = await fetch(`https://api.zhihu.com/images/${encodeURIComponent(imageId)}`, {
      credentials: "include",
      headers: { "x-requested-with": "fetch" },
    });
    if (resp.ok) {
      const data = await resp.json();
      if (data?.original_hash || data?.status === "completed") {
        return data;
      }
    }
    await sleep(800);
  }
  throw new Error("知乎图片处理超时");
}

async function zhihuPageOssPutWorker({ url, base64, contentType, authorization, ossDate, securityToken, userAgent }) {
  try {
    const bin = atob(base64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const blob = new Blob([arr], { type: contentType });
    const resp = await fetch(url, {
      method: "PUT",
      headers: {
        "Content-Type": contentType,
        Authorization: authorization,
        "x-oss-date": ossDate,
        "x-oss-security-token": securityToken,
        "x-oss-user-agent": userAgent,
      },
      body: blob,
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => "");
      return { ok: false, status: resp.status, detail: txt.slice(0, 180) };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, detail: String(err?.message || err) };
  }
}

/**
 * Official Zhihu binary image upload protocol:
 * MD5(bytes) -> POST https://api.zhihu.com/images -> OSS V1 PUT https://zhihu-pics-upload.zhimg.com/{object_key}
 */
async function uploadBinaryToZhihu(imgObj, zhihuTabId) {
  const bytes = base64ToUint8Array(imgObj.base64);
  const contentType = imgObj.mimeType || "image/png";
  const imageHash = md5Hex(bytes);

  const tokenResp = await fetch("https://api.zhihu.com/images", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "x-requested-with": "fetch",
    },
    body: JSON.stringify({
      image_hash: imageHash,
      source: "article",
    }),
  });
  if (!tokenResp.ok) {
    throw new Error(`知乎获取图片上传凭证失败 (${imgObj.name || "image"}): HTTP ${tokenResp.status}`);
  }
  const tokenData = await tokenResp.json();
  const uploadFile = tokenData?.upload_file;
  if (!uploadFile) {
    throw new Error(`知乎图片凭证返回异常: ${JSON.stringify(tokenData).slice(0, 160)}`);
  }

  // Image already exists on Zhihu CDN
  if (uploadFile.state === 1) {
    const detail = await waitForZhihuImageReady(uploadFile.image_id);
    if (detail?.original_hash) {
      return `https://pic4.zhimg.com/${detail.original_hash}`;
    }
  }

  const tok = tokenData?.upload_token;
  if (!tok?.access_id || !tok?.access_key || !tok?.access_token) {
    throw new Error(`知乎 OSS 凭证缺失 (${imgObj.name || "image"})`);
  }

  const objectKey = uploadFile.object_key;
  const ossDate = new Date().toUTCString();
  const ossUserAgent = "aliyun-sdk-js/6.8.0";
  const canonicalHeaders =
    `x-oss-date:${ossDate}\n` +
    `x-oss-security-token:${tok.access_token}\n` +
    `x-oss-user-agent:${ossUserAgent}`;
  const canonicalResource = `/zhihu-pics/${objectKey}`;
  const stringToSign = `PUT\n\n${contentType}\n${ossDate}\n${canonicalHeaders}\n${canonicalResource}`;
  const signature = await hmacSha1Base64(tok.access_key, stringToSign);
  const authorization = `OSS ${tok.access_id}:${signature}`;

  const putRes = await runInMainWorld(zhihuTabId, zhihuPageOssPutWorker, [
    {
      url: `https://zhihu-pics-upload.zhimg.com/${objectKey}`,
      base64: imgObj.base64,
      contentType,
      authorization,
      ossDate,
      securityToken: tok.access_token,
      userAgent: ossUserAgent,
    },
  ]);
  if (!putRes?.ok) {
    throw new Error(`知乎 OSS 上传失败 (${imgObj.name || "image"}): HTTP ${putRes?.status || "?"} ${putRes?.detail || ""}`);
  }

  // Wait briefly for Zhihu image processor to finalize canonical URL (with extension)
  try {
    const detail = await waitForZhihuImageReady(uploadFile.image_id);
    if (detail?.original_src) return detail.original_src;
    if (detail?.watermark_src) return detail.watermark_src;
    if (detail?.original_hash) {
      const ext = contentType === "image/gif" ? ".gif" : contentType === "image/jpeg" ? ".jpg" : ".png";
      return `https://pic4.zhimg.com/${detail.original_hash}${ext}`;
    }
  } catch {
    // fall through to direct objectKey URL
  }
  const ext = contentType === "image/gif" ? ".gif" : contentType === "image/jpeg" ? ".jpg" : ".png";
  return `https://pic4.zhimg.com/${objectKey}${ext}`;
}

export async function saveDraft(params) {
  const auth = await checkAuth();
  if (!auth.isAuthenticated) {
    throw createError("AUTH_REQUIRED", "知乎未登录，请先在 Chrome 登录知乎。", ZHIHU_WRITE_URL);
  }

  let columnObj = null;
  if (params.column) {
    const opts = await listOptions();
    const match = (opts.columns || []).find(
      (c) => c.title === params.column || c.id === params.column
    );
    if (match) {
      columnObj = { slug: match.id, title: match.title };
    }
  }

  const resolvedTopics = [];
  for (const topicName of (params.topics || []).slice(0, 3)) {
    resolvedTopics.push(await resolveZhihuTopicId(topicName));
  }

  const { tab, created } = await findOrOpenTab(
    "https://zhuanlan.zhihu.com/*",
    ZHIHU_WRITE_URL,
    { active: false }
  );

  const rawQuestion = String(params.question_id || params.question_url || "").trim();
  const qMatch = rawQuestion.match(/(\d{6,})/);
  const questionId = qMatch ? qMatch[1] : "";

  try {
    const preWarnings = [];
    let htmlContent = params.content_html || "";
    let uploadedBodyImages = 0;

    for (const img of params.images || []) {
      try {
        const remoteUrl = await uploadBinaryToZhihu(img, tab.id);
        htmlContent = htmlContent.split(img.placeholder).join(remoteUrl);
        uploadedBodyImages++;
      } catch (e) {
        preWarnings.push(String(e?.message || e));
      }
    }

    let titleImage = "";
    if (params.cover?.base64) {
      try {
        titleImage = await uploadBinaryToZhihu(params.cover, tab.id);
      } catch (e) {
        preWarnings.push(`封面上传失败：${e?.message || e}`);
      }
    }

    return await runInMainWorld(tab.id, zhihuPageSyncWorker, [
      {
        title: params.title || "",
        contentHtml: htmlContent,
        titleImage,
        uploadedBodyImages,
        preWarnings,
        topics: params.topics || [],
        resolvedTopics,
        columnObj,
        commentPermission: params.comment_permission || "anyone",
        disclaimerType: params.disclaimer_type || "",
        questionId,
        scheduleTime: String(params.schedule_time || "").trim(),
      },
    ]);
  } finally {
    if (created) {
      await closeTabQuietly(tab.id);
    }
  }
}
