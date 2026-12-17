#!/usr/bin/env python3
"""
本地无依赖内容视觉渲染脚本（基于本机 Chrome/Edge 无头模式，零 Playwright/Puppeteer 下载）：
- 读取 templates/brand/brand.json（品牌名称/标语/头像）与 posts/<slug>/xhs/cards.json，自动输出：
  1. 架构图/配图：自动扫描 posts/<slug>/assets/*.html 并渲染为同名 PNG
  2. 小红书 3:4 竖版卡片 PNG（1080x1440）：xhs/card-01.png ...
  3. 公众号 2.35:1 封面 PNG（1800x766）：assets/cover-wechat.png
  4. 知乎 16:9 封面 PNG（1600x900）：assets/cover-zhihu.png（仅存在 zhihu.md 时或配置需要时生成）
  5. 一站式本地验收画廊：preview.html（含合规质检、配图/封面/卡片预览、三端元数据与纯净文案一键复制）

用法：
    uv run --python 3.11 python scripts/render_post.py posts/2026-01-hello-mirrorpress
"""

from __future__ import annotations

import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any, Dict, List, Tuple

REPO_ROOT = Path(__file__).resolve().parent.parent
TEMPLATES_DIR = REPO_ROOT / "templates"

# 复用同目录配置与质检逻辑
sys.path.insert(0, str(Path(__file__).resolve().parent))
import brand_config  # noqa: E402
import check_post  # noqa: E402


def find_browser() -> str:
    """自动定位本机已安装的 Chrome 或 Edge（无需额外下载 Playwright 浏览器）。"""
    candidates = [
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    ]
    for path in candidates:
        if os.path.exists(path):
            return path
    for name in ("chrome", "msedge", "google-chrome", "chromium", "chromium-browser"):
        found = shutil.which(name)
        if found:
            return found
    raise RuntimeError("未找到本机 Chrome 或 Edge，请安装 Chrome/Edge 后重试。")


def rich_text(text: str) -> str:
    """安全转义 HTML，同时保留 <hl>、<accent> 与 <br> 排版标记。"""
    escaped = html.escape(text)
    escaped = re.sub(r"&lt;(/?(?:hl|accent))&gt;", r"<\1>", escaped)
    escaped = escaped.replace("&lt;br&gt;", "<br>").replace("&lt;br/&gt;", "<br>").replace("\n", "<br>")
    return escaped


def extract_clean_xhs_body(copy_raw: str) -> str:
    """去掉 xhs/copy.md 第一行标题，避免在小红书正文框里与标题栏重复。"""
    lines = copy_raw.strip().splitlines()
    if len(lines) <= 1:
        return copy_raw.strip()
    rest = "\n".join(lines[1:]).lstrip()
    return rest or copy_raw.strip()


def build_card_body(card: Dict[str, Any], brand: Dict[str, Any], avatar_uri: str) -> Tuple[str, str]:
    ctype = card.get("type", "bullets")
    brand_name = html.escape(str(brand.get("brand_name", "YourBrand")))
    brand_tagline = html.escape(str(brand.get("tagline", "")))

    if ctype == "cover":
        eyebrow = f'<div class="cover-eyebrow">{rich_text(card["eyebrow"])}</div>' if card.get("eyebrow") else ""
        title = f'<h1 class="cover-title">{rich_text(card.get("title", ""))}</h1>'
        subtitle = f'<p class="cover-subtitle">{rich_text(card["subtitle"])}</p>' if card.get("subtitle") else ""

        pills_html = ""
        if card.get("pills"):
            pills = "".join(f'<span class="pill">{rich_text(p)}</span>' for p in card["pills"])
            pills_html = f'<div class="cover-pills">{pills}</div>'

        metrics_html = ""
        if card.get("metrics"):
            boxes = "".join(
                f'<div class="metric-box"><div class="metric-val">{rich_text(m["value"])}</div>'
                f'<div class="metric-label">{rich_text(m["label"])}</div></div>'
                for m in card["metrics"][:3]
            )
            metrics_html = f'<div class="cover-metric-row">{boxes}</div>'

        return "layout-cover", "\n".join([eyebrow, title, subtitle, pills_html, metrics_html])

    if ctype == "bullets":
        title = f'<h2 class="section-title">{rich_text(card.get("title", ""))}</h2>'
        lead = f'<p class="section-lead">{rich_text(card["lead"])}</p>' if card.get("lead") else ""
        items = []
        for idx, item in enumerate(card.get("items", []), start=1):
            num = item.get("num", f"{idx:02d}")
            items.append(
                f'<div class="bullet-card">'
                f'<div class="bullet-idx">{html.escape(str(num))}</div>'
                f'<div class="bullet-content">'
                f'<h3>{rich_text(item.get("title", ""))}</h3>'
                f'<p>{rich_text(item.get("desc", ""))}</p>'
                f"</div></div>"
            )
        list_html = f'<div class="bullet-list">{"".join(items)}</div>'
        callout = f'<div class="callout-box">{rich_text(card["callout"])}</div>' if card.get("callout") else ""
        return "layout-bullets", "\n".join([title, lead, list_html, callout])

    if ctype == "compare":
        title = f'<h2 class="section-title">{rich_text(card.get("title", ""))}</h2>'
        lead = f'<p class="section-lead">{rich_text(card["lead"])}</p>' if card.get("lead") else ""
        old_items = "".join(
            f'<li><span class="compare-icon">×</span><span>{rich_text(x)}</span></li>'
            for x in card.get("old_items", [])
        )
        new_items = "".join(
            f'<li><span class="compare-icon">✓</span><span>{rich_text(x)}</span></li>'
            for x in card.get("new_items", [])
        )
        callout = f'<div class="callout-box">{rich_text(card["callout"])}</div>' if card.get("callout") else ""
        body = (
            f"{title}{lead}"
            f'<div class="compare-stack">'
            f'<div class="compare-panel old">'
            f'<span class="panel-badge">{rich_text(card.get("old_label", "常见痛点"))}</span>'
            f'<ul class="compare-items">{old_items}</ul>'
            f"</div>"
            f'<div class="compare-panel new">'
            f'<span class="panel-badge">{rich_text(card.get("new_label", "更优解法"))}</span>'
            f'<ul class="compare-items">{new_items}</ul>'
            f"</div></div>{callout}"
        )
        return "layout-compare", body

    if ctype == "code":
        title = f'<h2 class="section-title">{rich_text(card.get("title", ""))}</h2>'
        lead = f'<p class="section-lead">{rich_text(card["lead"])}</p>' if card.get("lead") else ""
        term_title = html.escape(card.get("terminal_title", "terminal — zsh"))
        colored_lines = []
        for raw_line in card.get("code", "").splitlines():
            esc_line = html.escape(raw_line)
            if raw_line.lstrip().startswith("#"):
                colored_lines.append(f'<span class="code-comment">{esc_line}</span>')
            elif raw_line.strip():
                colored_lines.append(f'<span class="code-cmd">{esc_line}</span>')
            else:
                colored_lines.append("")
        code_html = "\n".join(colored_lines)
        terminal = (
            f'<div class="terminal">'
            f'<div class="terminal-header">'
            f'<div class="terminal-dots"><span></span><span></span><span></span></div>'
            f'<div class="terminal-title">{term_title}</div>'
            f"</div>"
            f'<pre class="terminal-body">{code_html}</pre>'
            f"</div>"
        )
        notes_html = ""
        if card.get("notes"):
            cards_html = "".join(
                f'<div class="note-card"><h4>{rich_text(n["title"])}</h4><p>{rich_text(n["desc"])}</p></div>'
                for n in card["notes"][:4]
            )
            notes_html = f'<div class="note-grid">{cards_html}</div>'
        return "layout-code", "\n".join([title, lead, terminal, notes_html])

    if ctype == "ending":
        title = f'<h2 class="section-title">{rich_text(card.get("title", "写在最后"))}</h2>'
        summary_items = "".join(
            f'<div class="summary-item"><span class="summary-mark">▸</span><span>{rich_text(s)}</span></div>'
            for s in card.get("summary", [])
        )
        summary_box = f'<div class="summary-card">{summary_items}</div>' if summary_items else ""
        question = ""
        if card.get("question"):
            question = (
                f'<div class="question-box">'
                f'<div class="question-label">// 评论区聊聊</div>'
                f'<div class="question-text">{rich_text(card["question"])}</div>'
                f"</div>"
            )
        avatar_tag = f'<img class="brand-hero-avatar" src="{avatar_uri}" alt="{brand_name}" />' if avatar_uri else ""
        hero = (
            f'<div class="brand-hero-card">'
            f"{avatar_tag}"
            f'<div><div class="brand-hero-name">{brand_name}</div>'
            f'<div class="brand-hero-bio">{brand_tagline}</div></div>'
            f"</div>"
        )
        return "layout-ending", "\n".join([title, summary_box, question, hero])

    raise ValueError(f"不支持的卡片类型：{ctype}")


def screenshot_html(browser: str, html_content: str, out_png: Path, width: int, height: int) -> None:
    out_png = out_png.resolve()
    out_png.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="content_studio_render_") as tmpdir:
        tmp_path = Path(tmpdir)
        html_file = tmp_path / "page.html"
        profile_dir = tmp_path / "profile"
        html_file.write_text(html_content, encoding="utf-8")

        cmd = [
            browser,
            "--headless=new",
            f"--user-data-dir={profile_dir}",
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-gpu",
            "--hide-scrollbars",
            "--force-device-scale-factor=1",
            f"--window-size={width},{height}",
            f"--screenshot={out_png}",
            html_file.as_uri(),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if res.returncode != 0 or not out_png.exists():
            raise RuntimeError(f"渲染失败 ({out_png.name}): exit={res.returncode}\n{res.stderr}")


def detect_diagram_size(html_src: str) -> Tuple[int, int]:
    """从注释 <!-- size: WxH --> 或 CSS 宽高自动识别架构图画布尺寸。"""
    m = re.search(r"<!--\s*size\s*:\s*(\d+)\s*[xX×]\s*(\d+)\s*-->", html_src)
    if m:
        return int(m.group(1)), int(m.group(2))
    m_css = re.search(r"width\s*:\s*(\d+)px\s*;\s*height\s*:\s*(\d+)px", html_src)
    if m_css:
        return int(m_css.group(1)), int(m_css.group(2))
    return 1600, 920


def render_asset_diagrams(
    browser: str,
    post_dir: Path,
    brand: Dict[str, Any],
    avatar_uri: str,
) -> List[Path]:
    """自动渲染 posts/<slug>/assets/*.html 架构图/信息图为同名 PNG。"""
    assets_dir = post_dir / "assets"
    if not assets_dir.exists():
        return []
    rendered_pngs: List[Path] = []
    for html_file in sorted(assets_dir.glob("*.html")):
        raw = html_file.read_text(encoding="utf-8-sig")
        raw = (
            raw.replace("{{BRAND_NAME}}", html.escape(str(brand.get("brand_name", ""))))
            .replace("{{BRAND_SUB}}", html.escape(str(brand.get("short_sub", ""))))
            .replace("{{AVATAR_DATA_URI}}", avatar_uri)
        )
        w, h = detect_diagram_size(raw)
        out_png = html_file.with_suffix(".png")
        screenshot_html(browser, raw, out_png, w, h)
        rendered_pngs.append(out_png)
        print(f"  [OK] {out_png.relative_to(post_dir).as_posix()} ({w}x{h} · 自动架构图)")
    return rendered_pngs


def render_cover(
    browser: str,
    cover_tpl: str,
    brand: Dict[str, Any],
    avatar_uri: str,
    cover_cfg: Dict[str, Any],
    out_png: Path,
    *,
    width: int,
    height: int,
    title_size: str,
    subtitle_size: str,
    avatar_size: str,
    padding: str,
    text_max_w: str,
) -> None:
    brand_name = html.escape(str(brand.get("brand_name", "YourBrand")))
    default_tag = str(brand.get("short_sub", "AI 技术与独立造物"))
    rendered = (
        cover_tpl.replace("{{WIDTH}}", str(width))
        .replace("{{HEIGHT}}", str(height))
        .replace("{{PADDING}}", padding)
        .replace("{{TEXT_MAX_W}}", text_max_w)
        .replace("{{TITLE_SIZE}}", title_size)
        .replace("{{SUBTITLE_SIZE}}", subtitle_size)
        .replace("{{AVATAR_SIZE}}", avatar_size)
        .replace("{{BRAND_NAME}}", brand_name)
        .replace("{{BADGE}}", rich_text(cover_cfg.get("badge", brand.get("kicker_default", "AI TECH"))))
        .replace("{{TITLE}}", rich_text(cover_cfg.get("title", "")))
        .replace("{{SUBTITLE}}", rich_text(cover_cfg.get("subtitle", "")))
        .replace("{{FOOTER_TAG}}", rich_text(cover_cfg.get("footer_tag", default_tag)))
        .replace("{{AVATAR_DATA_URI}}", avatar_uri)
    )
    screenshot_html(browser, rendered, out_png, width, height)


def build_preview_html(
    post_dir: Path,
    brand: Dict[str, Any],
    cards_data: Dict[str, Any],
    diagram_pngs: List[Path],
    card_pngs: List[Path],
    cover_wechat: Path | None,
    cover_zhihu: Path | None,
    issues: List[check_post.Issue],
) -> Path:
    def read_or_placeholder(p: Path, fallback: str) -> str:
        return p.read_text(encoding="utf-8-sig") if p.exists() else fallback

    wechat_text = read_or_placeholder(post_dir / "wechat.md", "（尚未生成）")
    zhihu_exists = (post_dir / "zhihu.md").exists()
    zhihu_text = read_or_placeholder(post_dir / "zhihu.md", "（本次题材已按规则跳过知乎）")
    xhs_copy_raw = read_or_placeholder(post_dir / "xhs" / "copy.md", "")
    xhs_clean_body = extract_clean_xhs_body(xhs_copy_raw) if xhs_copy_raw else "（尚未生成）"

    xhs_title = str(cards_data.get("xhs_title", "")).strip()
    wechat_summary = str(cards_data.get("wechat_summary", "")).strip()
    wechat_collection = str(cards_data.get("wechat_collection", "")).strip()
    zhihu_topics = cards_data.get("zhihu_topics") or []
    zhihu_topics_str = " / ".join(str(t) for t in zhihu_topics)

    errors = [i for i in issues if i.level == "ERROR"]
    warns = [i for i in issues if i.level == "WARN"]
    infos = [i for i in issues if i.level == "INFO"]

    if not errors and not warns:
        info_rows = "".join(
            f'<li class="info"><strong>[INFO]</strong> ({html.escape(i.scope)}) {html.escape(i.message)}</li>'
            for i in infos
        )
        status_html = '<div class="badge pass">✓ 合规与隐私检查全部通过（0 红线错误 · 0 警告）</div>'
        if info_rows:
            status_html += f'<ul class="issues">{info_rows}</ul>'
    else:
        rows = "".join(
            f'<li class="{i.level.lower()}"><strong>[{i.level}]</strong> ({html.escape(i.scope)}) {html.escape(i.message)}</li>'
            for i in issues
        )
        badge_cls = "fail" if errors else "warn"
        status_html = f'<div class="badge {badge_cls}">红线错误 {len(errors)} · 提醒 {len(warns)} · 提示 {len(infos)}</div><ul class="issues">{rows}</ul>'

    covers_html = ""
    if cover_wechat and cover_wechat.exists():
        covers_html += f'<div class="cover-item"><h3>微信公众号封面（2.35:1 · 1800×766）</h3><img src="{cover_wechat.relative_to(post_dir).as_posix()}" /></div>'
    if cover_zhihu and cover_zhihu.exists():
        covers_html += f'<div class="cover-item"><h3>知乎专栏封面（16:9 · 1600×900）</h3><img src="{cover_zhihu.relative_to(post_dir).as_posix()}" /></div>'
    for diag in diagram_pngs:
        if diag.exists():
            covers_html += f'<div class="cover-item"><h3>自动渲染架构图（{html.escape(diag.name)}）</h3><img src="{diag.relative_to(post_dir).as_posix()}" /></div>'

    cards_grid = "".join(
        f'<div class="card-thumb"><img src="{p.relative_to(post_dir).as_posix()}" /><span>{p.name}</span></div>'
        for p in card_pngs
    )

    meta_items: List[str] = []
    if xhs_title:
        meta_items.append(
            f'<div class="meta-card">'
            f'<div class="meta-head"><span>小红书标题（{len(xhs_title)}/20 字）</span>'
            f'<button onclick="copyText({json.dumps(xhs_title, ensure_ascii=False)}, this)">复制标题</button></div>'
            f'<div class="meta-val">{html.escape(xhs_title)}</div>'
            f'<div class="meta-hint">发多图卡片请打开：<a href="https://creator.xiaohongshu.com/publish/publish?from=menu&target=image" target="_blank">小红书图文发布页（target=image）</a></div>'
            f"</div>"
        )
    if wechat_summary or wechat_collection:
        meta_items.append(
            f'<div class="meta-card">'
            f'<div class="meta-head"><span>公众号摘要 & 合集（{html.escape(wechat_collection or "待选")}）</span>'
            f'<button onclick="copyText({json.dumps(wechat_summary, ensure_ascii=False)}, this)">复制摘要</button></div>'
            f'<div class="meta-val">{html.escape(wechat_summary or "（未配置 wechat_summary）")}</div>'
            f"</div>"
        )
    if zhihu_exists:
        meta_items.append(
            f'<div class="meta-card">'
            f'<div class="meta-head"><span>知乎推荐话题（{len(zhihu_topics)} 个）</span>'
            f'<button onclick="copyText({json.dumps(zhihu_topics_str, ensure_ascii=False)}, this)">复制话题</button></div>'
            f'<div class="meta-val">{html.escape(zhihu_topics_str or "（未配置 zhihu_topics）")}</div>'
            f'<div class="meta-hint">知乎草稿手动补：封面 <code>assets/cover-zhihu.png</code> + 专栏「{html.escape(str(brand.get("zhihu_column", "")))}」</div>'
            f"</div>"
        )
    meta_section = f'<div class="meta-grid">{"".join(meta_items)}</div>' if meta_items else ""

    brand_name = html.escape(str(brand.get("brand_name", "Content Studio")))
    page = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<title>{brand_name} · 发布验收台（{html.escape(post_dir.name)}）</title>
<style>
  body {{ margin: 0; padding: 32px 40px 64px; background: #0a0f16; color: #e6edf3; font-family: "Noto Sans SC", "Microsoft YaHei", sans-serif; }}
  h1 {{ font-size: 26px; margin: 0 0 8px; }}
  .sub {{ color: #8b949e; margin-bottom: 24px; font-size: 14px; }}
  section {{ background: #111927; border: 1px solid rgba(255,255,255,0.08); border-radius: 16px; padding: 22px 26px; margin-bottom: 24px; }}
  h2 {{ font-size: 18px; margin: 0 0 16px; color: #22d3ee; }}
  h3 {{ font-size: 14px; color: #b8c4d4; margin: 0 0 10px; }}
  a {{ color: #22d3ee; text-decoration: none; }}
  a:hover {{ text-decoration: underline; }}
  code {{ background: rgba(34,211,238,0.12); color: #67e8f9; padding: 1px 6px; border-radius: 4px; font-family: "Cascadia Mono", Consolas, monospace; font-size: 12px; }}
  .badge {{ display: inline-block; padding: 6px 14px; border-radius: 999px; font-size: 13px; font-weight: 700; }}
  .badge.pass {{ background: rgba(0,240,181,0.14); color: #00f0b5; }}
  .badge.warn {{ background: rgba(245,158,11,0.16); color: #fbbf24; }}
  .badge.fail {{ background: rgba(244,63,94,0.16); color: #fda4af; }}
  .issues {{ margin: 12px 0 0; padding-left: 18px; font-size: 13px; line-height: 1.8; }}
  .issues li.error {{ color: #fda4af; }}
  .issues li.warn {{ color: #fde68a; }}
  .issues li.info {{ color: #93c5fd; }}
  .meta-grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; margin-top: 16px; }}
  .meta-card {{ background: #0a101a; border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 14px 16px; display: flex; flex-direction: column; gap: 8px; }}
  .meta-head {{ display: flex; justify-content: space-between; align-items: center; font-size: 12.5px; color: #8b949e; }}
  .meta-val {{ font-size: 14px; color: #f1f5f9; font-weight: 600; line-height: 1.5; }}
  .meta-hint {{ font-size: 12px; color: #8b949e; }}
  .covers {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); gap: 20px; }}
  .cover-item img {{ width: 100%; border-radius: 12px; border: 1px solid rgba(255,255,255,0.1); }}
  .cards-grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px; }}
  .card-thumb {{ text-align: center; }}
  .card-thumb img {{ width: 100%; border-radius: 12px; border: 1px solid rgba(255,255,255,0.1); display: block; }}
  .card-thumb span {{ display: inline-block; margin-top: 6px; font-size: 12px; color: #8b949e; font-family: Consolas, monospace; }}
  .copy-grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 18px; }}
  .copy-box {{ display: flex; flex-direction: column; gap: 10px; }}
  .copy-head {{ display: flex; justify-content: space-between; align-items: center; }}
  button {{ cursor: pointer; background: rgba(34,211,238,0.14); color: #22d3ee; border: 1px solid rgba(34,211,238,0.35); border-radius: 8px; padding: 5px 11px; font-size: 12px; font-weight: 600; }}
  button:hover {{ background: rgba(34,211,238,0.25); }}
  textarea {{ width: 100%; height: 280px; background: #070b11; color: #dbeafe; border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 12px; font-family: "Cascadia Mono", Consolas, monospace; font-size: 12.5px; line-height: 1.6; resize: vertical; box-sizing: border-box; }}
</style>
</head>
<body>
  <h1>{brand_name} · 发布验收台（{html.escape(post_dir.name)}）</h1>
  <div class="sub">人工终审铁律：在此检查封面、架构图、卡片与合规状态 → 运行 publish_drafts.py 推草稿箱 → 人工复核后手动发布</div>

  <section>
    <h2>1. 合规与隐私质检 + 快捷元数据</h2>
    {status_html}
    {meta_section}
  </section>

  <section>
    <h2>2. 封面与架构图预览</h2>
    <div class="covers">{covers_html or '<p>未在 cards.json 中配置 covers。</p>'}</div>
  </section>

  <section>
    <h2>3. 小红书 3:4 卡片画廊（共 {len(card_pngs)} 张）</h2>
    <div class="cards-grid">{cards_grid}</div>
  </section>

  <section>
    <h2>4. 三端文案一键复制</h2>
    <div class="copy-grid">
      <div class="copy-box">
        <div class="copy-head"><h3>微信公众号（wechat.md）</h3><button onclick="copyEl('ta-wechat', this)">一键复制</button></div>
        <textarea id="ta-wechat" readonly>{html.escape(wechat_text)}</textarea>
      </div>
      <div class="copy-box">
        <div class="copy-head"><h3>知乎专栏（zhihu.md）</h3><button onclick="copyEl('ta-zhihu', this)">一键复制</button></div>
        <textarea id="ta-zhihu" readonly>{html.escape(zhihu_text)}</textarea>
      </div>
      <div class="copy-box">
        <div class="copy-head"><h3>小红书正文（已去重复标题，直接贴正文框）</h3><button onclick="copyEl('ta-xhs', this)">一键复制</button></div>
        <textarea id="ta-xhs" readonly>{html.escape(xhs_clean_body)}</textarea>
      </div>
    </div>
  </section>

  <script>
    async function copyEl(id, btn) {{
      const el = document.getElementById(id);
      await navigator.clipboard.writeText(el.value);
      flashBtn(btn);
    }}
    async function copyText(str, btn) {{
      await navigator.clipboard.writeText(str);
      flashBtn(btn);
    }}
    function flashBtn(btn) {{
      const old = btn.textContent;
      btn.textContent = '✓ 已复制';
      setTimeout(() => btn.textContent = old, 1500);
    }}
  </script>
</body>
</html>
"""
    preview_path = post_dir / "preview.html"
    preview_path.write_text(page, encoding="utf-8")
    return preview_path


def main() -> int:
    if len(sys.argv) < 2:
        print("用法: uv run --python 3.11 python scripts/render_post.py posts/<slug>")
        return 2

    post_dir = Path(sys.argv[1]).resolve()
    cards_json = post_dir / "xhs" / "cards.json"
    if not cards_json.exists():
        print(f"[ERROR] 找不到 {cards_json}")
        return 1

    brand = brand_config.load_brand()
    avatar_uri = brand_config.load_avatar_data_uri(brand)
    data = json.loads(cards_json.read_text(encoding="utf-8-sig"))
    browser = find_browser()
    card_tpl = (TEMPLATES_DIR / "xhs-card.html").read_text(encoding="utf-8-sig")
    cover_tpl = (TEMPLATES_DIR / "cover.html").read_text(encoding="utf-8-sig")

    brand_name_esc = html.escape(str(brand.get("brand_name", "YourBrand")))
    brand_sub_esc = html.escape(str(brand.get("short_sub", "AI 技术与独立造物")))

    print(f"使用浏览器：{browser}（品牌：{brand.get('brand_name')}）")

    # 1. 自动渲染 assets/*.html 架构图/信息图
    diagram_pngs = render_asset_diagrams(browser, post_dir, brand, avatar_uri)

    # 2. 渲染小红书 3:4 卡片
    cards = data.get("cards", [])
    total = len(cards)
    kicker_default = data.get("kicker", brand.get("kicker_default", "CONTENT STUDIO · AI TECH"))
    card_pngs: List[Path] = []

    for idx, card in enumerate(cards, start=1):
        layout_cls, body_html = build_card_body(card, brand, avatar_uri)
        kicker = card.get("kicker", kicker_default)
        page_num = f"{idx:02d} / {total:02d}"
        footer_hint = "END OF LOG" if idx == total else "SWIPE →"

        canvas_extra = "is-ending" if card.get("type") == "ending" else ""
        rendered = (
            card_tpl.replace("{{CANVAS_EXTRA_CLASS}}", canvas_extra)
            .replace("{{BRAND_NAME}}", brand_name_esc)
            .replace("{{BRAND_SUB}}", brand_sub_esc)
            .replace("{{KICKER}}", html.escape(kicker))
            .replace("{{PAGE_NUM}}", page_num)
            .replace("{{LAYOUT_CLASS}}", layout_cls)
            .replace("{{BODY_HTML}}", body_html)
            .replace("{{AVATAR_DATA_URI}}", avatar_uri)
            .replace("{{FOOTER_HINT}}", footer_hint)
        )
        out_png = post_dir / "xhs" / f"card-{idx:02d}.png"
        screenshot_html(browser, rendered, out_png, 1080, 1440)
        card_pngs.append(out_png)
        print(f"  [OK] {out_png.relative_to(post_dir).as_posix()} (1080x1440)")

    # 3. 渲染公众号 2.35:1 封面与知乎 16:9 封面
    cover_wechat: Path | None = None
    cover_zhihu: Path | None = None
    covers_cfg = data.get("covers")
    if covers_cfg:
        cover_wechat = post_dir / "assets" / "cover-wechat.png"
        render_cover(
            browser,
            cover_tpl,
            brand,
            avatar_uri,
            covers_cfg,
            cover_wechat,
            width=1800,
            height=766,
            title_size="72px",
            subtitle_size="30px",
            avatar_size="340px",
            padding="64px 96px",
            text_max_w="1120px",
        )
        print(f"  [OK] {cover_wechat.relative_to(post_dir).as_posix()} (1800x766 · 2.35:1)")

        if (post_dir / "zhihu.md").exists() or data.get("post_type") != "essay":
            cover_zhihu = post_dir / "assets" / "cover-zhihu.png"
            render_cover(
                browser,
                cover_tpl,
                brand,
                avatar_uri,
                covers_cfg,
                cover_zhihu,
                width=1600,
                height=900,
                title_size="70px",
                subtitle_size="30px",
                avatar_size="380px",
                padding="76px 96px",
                text_max_w="940px",
            )
            print(f"  [OK] {cover_zhihu.relative_to(post_dir).as_posix()} (1600x900 · 16:9)")

    # 4. 执行合规质检 + 生成一站式预览页
    issues = check_post.check_post_dir(post_dir)
    preview_path = build_preview_html(
        post_dir, brand, data, diagram_pngs, card_pngs, cover_wechat, cover_zhihu, issues
    )
    print(f"  [OK] 一站式验收页：{preview_path}")

    errors = [i for i in issues if i.level == "ERROR"]
    if errors:
        print(f"\n[WARN] 质检发现 {len(errors)} 项红线错误，请打开验收页或运行 check_post.py 修复后再发布！")
        return 1
    print("\n[DONE] 渲染与合规质检全部完成！")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
