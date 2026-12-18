# AgentPress Chrome Extension — Privacy Policy

**Effective Date**: December 2026  
**License**: GNU GPL-3.0 (Creator outputs are 100% exempt and owned solely by the user)  
**Project**: AgentPress (`https://github.com/ericperfect/AgentPress`)

## 1. Zero Data Collection (100% Local-First & Draft-Only)

AgentPress is an open-source (GPL-3.0) browser extension designed strictly as a **local 1:1 preview studio and draft-preparation assistant** for your own logged-in accounts on WeChat Official Account (`mp.weixin.qq.com`), Zhihu (`zhuanlan.zhihu.com` / `www.zhihu.com`), and Xiaohongshu (`creator.xiaohongshu.com`).

- **We do NOT operate any remote server, cloud backend, analytics service, or telemetry endpoint.**
- **We do NOT collect, transmit, store remotely, or sell any user data, browser cookies, session tokens, article drafts, images, or personal information.**
- **Strictly Draft-Only / Fill-Only**: AgentPress physically does NOT include automated live-publishing logic. Every final publish action is performed manually by the human creator.

## 2. How Local Storage & Optional Local MCP Bridge Work

- Your brand settings, uploaded avatar DataURL, custom local privacy blocklist, Studio draft inbox, cached platform options, and rolling 50-entry audit log stay strictly inside `chrome.storage.local` on your own device.
- On fresh installation, the optional local MCP bridge toggle defaults to **OFF** so the extension works completely standalone with zero local network traffic.
- If you explicitly enable the local MCP bridge, communication runs exclusively over loopback (`127.0.0.1`), authenticated by a local pairing token; the `/ws` endpoint verifies the token and rejects any non-`chrome-extension://` web `Origin` header to defend against Cross-Site WebSocket Hijacking (CSWSH).

## 3. Permissions Justification

- `storage`: Stores local brand preferences, Studio drafts, custom privacy blocklist, cached platform options, bridge token, and audit log locally.
- `unlimitedStorage`: Allows storing user-uploaded high-resolution avatars, custom pass-through covers/images, and multi-draft inbox history locally in `chrome.storage.local` without hitting Chrome's default 10 MB quota.
- `alarms`: Periodically keeps alive / reconnects cleanly to your optional local `127.0.0.1` bridge when MCP mode is enabled.
- `tabs` & `scripting`: Interacts strictly with your open creator draft pages on the declared platforms to read real option lists (collections/columns/activities) and fill titles, covers, tags, and draft settings on your behalf.
- `cookies`: Reads same-origin anti-CSRF tokens (e.g., Zhihu `_xsrf`) locally when saving drafts via your own logged-in browser session.
- `host_permissions`: Restricted strictly to the three supported creator platforms and Zhihu's official image-upload endpoints — never `<all_urls>`:
  - `https://mp.weixin.qq.com/*` (WeChat Official Account draft & material endpoints)
  - `https://www.zhihu.com/*`, `https://zhuanlan.zhihu.com/*`, `https://api.zhihu.com/*`, `https://zhihu-pics-upload.zhimg.com/*` (Zhihu column draft, topic lookup, and official signed OSS image upload)
  - `https://creator.xiaohongshu.com/*` (Xiaohongshu creator native multi-image fill-only/draft page)
