#!/usr/bin/env python3
"""
全自动多平台草稿箱推送脚本（基于本地 WechatSync Chrome 扩展 + @wechatsync/cli）。

核心特性：
1. 自动加载根目录 .env 中的 WECHATSYNC_TOKEN（绝不入 Git）与 templates/brand/brand.json
2. 自动运行 check_post.py 红线与隐私质检（存在 ERROR 自动中止）
3. 自动按题材路由目标平台：存在 zhihu.md 时推知乎，个人随笔（无 zhihu.md）自动跳过知乎
4. 推送前自动体检（wechatsync doctor --json）：未连接浏览器或某平台 Cookie 过期时立即给出直达登录链接，不阻塞其他已登录平台
5. 小红书智能模式（--xhs-mode auto|image|article|skip）：
   - 存在 3:4 卡片图（xhs/card-*.png）时默认走原生「多图滑动图文笔记（target=image）」指引，避开长文笔记白框裁切；
   - 可加 --open-xhs 一键打开图片文件夹 + 小红书发布页 + 复制纯净正文到剪贴板；
   - 如需推长文草稿，可显式传 --xhs-mode article
6. 严格遵守人工终审铁律：所有平台只推草稿箱，绝不自动点击公开发布

用法：
    uv run --python 3.11 python scripts/publish_drafts.py posts/2026-01-hello-mirrorpress
    uv run --python 3.11 python scripts/publish_drafts.py posts/2026-01-hello-mirrorpress --check-only
    uv run --python 3.11 python scripts/publish_drafts.py posts/2026-01-hello-mirrorpress --dry-run
    uv run --python 3.11 python scripts/publish_drafts.py posts/2026-01-hello-mirrorpress --open-xhs
"""

from __future__ import annotations

import argparse
import html
import json
import os
import re
import shutil
import subprocess
import sys
import webbrowser
from pathlib import Path
from typing import Any, Dict, List, Set, Tuple

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import brand_config  # noqa: E402
import check_post  # noqa: E402

PLATFORM_LOGIN_URLS = {
    "weixin": "https://mp.weixin.qq.com/",
    "zhihu": "https://zhuanlan.zhihu.com/write",
    "xiaohongshu": "https://creator.xiaohongshu.com/login",
    "juejin": "https://juejin.cn/editor/drafts/new",
    "csdn": "https://mp.csdn.net/mp_blog/creation/editor",
}
XHS_IMAGE_PUBLISH_URL = "https://creator.xiaohongshu.com/publish/publish?from=menu&target=image"

# 展开具体色值的微信内联友好 CSS（兼容 juice 内联编译与微信客户端解析，不依赖 CSS var()）
WECHAT_INLINE_CSS = """
body, section {
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif;
  font-size: 15px;
  line-height: 1.85;
  color: #1f2937;
  letter-spacing: 0.03em;
  word-break: normal;
  overflow-wrap: break-word;
}
h2 {
  font-size: 18px;
  font-weight: 700;
  color: #0f172a;
  margin: 28px 0 14px;
  padding: 5px 10px 5px 12px;
  border-left: 4px solid #0891b2;
  background-color: #f0f9ff;
  line-height: 1.45;
}
h3 {
  font-size: 16px;
  font-weight: 700;
  color: #0e7490;
  margin: 22px 0 10px;
  line-height: 1.45;
}
p {
  margin: 0 0 14px;
  line-height: 1.85;
  color: #1f2937;
}
strong {
  color: #0f172a;
  font-weight: 700;
}
em {
  color: #64748b;
}
blockquote {
  margin: 18px 0;
  padding: 12px 16px;
  border-left: 3px solid #06b6d4;
  background-color: #f8fafc;
  color: #334155;
  font-size: 14px;
  line-height: 1.75;
}
blockquote p {
  margin: 0 0 6px;
  color: #334155;
  font-size: 14px;
}
ul, ol {
  margin: 10px 0 16px;
  padding-left: 22px;
}
li {
  margin: 6px 0;
  line-height: 1.8;
  color: #1f2937;
}
code {
  font-family: "Cascadia Mono", Consolas, Menlo, monospace;
  font-size: 13px;
  color: #0e7490;
  background-color: #ecfeff;
  border: 1px solid #cffafe;
  padding: 1px 5px;
  border-radius: 4px;
}
pre {
  margin: 18px 0;
  padding: 14px 16px;
  background-color: #0d1520;
  color: #e6edf3;
  border-radius: 8px;
  overflow-x: auto;
  line-height: 1.65;
  font-size: 13px;
  white-space: pre-wrap;
  word-break: break-word;
}
pre code {
  background-color: transparent;
  border: none;
  padding: 0;
  color: #e6edf3;
  font-size: 13px;
}
table {
  width: 100%;
  border-collapse: collapse;
  margin: 18px 0;
  font-size: 13.5px;
  line-height: 1.65;
}
th {
  background-color: #0f172a;
  color: #f8fafc;
  font-weight: 600;
  text-align: left;
  padding: 9px 11px;
  border: 1px solid #1e293b;
  word-break: normal;
  overflow-wrap: break-word;
}
th strong {
  color: #22d3ee;
  font-weight: 700;
}
td {
  padding: 8px 11px;
  border: 1px solid #e2e8f0;
  vertical-align: top;
  color: #1f2937;
  word-break: normal;
  overflow-wrap: break-word;
}
th:first-child, td:first-child {
  white-space: nowrap;
}
hr {
  border: none;
  border-top: 1px solid #e2e8f0;
  margin: 24px 0;
}
img {
  display: block;
  max-width: 100%;
  margin: 16px auto;
  border-radius: 8px;
}
"""


def load_dotenv() -> Dict[str, str]:
    env_map: Dict[str, str] = {}
    env_path = REPO_ROOT / ".env"
    if not env_path.exists():
        return env_map
    for raw in env_path.read_text(encoding="utf-8-sig").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        env_map[k.strip()] = v.strip().strip('"').strip("'")
    return env_map


def find_wechatsync() -> Tuple[str, str]:
    """返回 (wechatsync 可执行文件路径, 需置于 PATH 前端的 node bin 目录)。"""
    user_node_dir = Path.home() / ".local" / "nodejs"
    candidates = [
        (user_node_dir / "wechatsync.cmd", str(user_node_dir)),
        (user_node_dir / "wechatsync", str(user_node_dir)),
        (Path(r"C:\Program Files\nodejs\wechatsync.cmd"), r"C:\Program Files\nodejs"),
    ]
    for exe, bin_dir in candidates:
        if exe.exists():
            return str(exe), bin_dir
    found = shutil.which("wechatsync")
    if found:
        return found, str(Path(found).parent)
    raise RuntimeError("未找到 wechatsync CLI，请先安装：npm install -g @wechatsync/cli")


def build_clean_env(bin_dir: str, token: str, ws_port: str) -> Dict[str, str]:
    env = os.environ.copy()
    sep = ";" if os.name == "nt" else ":"
    env["PATH"] = f"{bin_dir}{sep}{env.get('PATH', '')}"
    if token:
        env["WECHATSYNC_TOKEN"] = token
    env["SYNC_WS_PORT"] = ws_port
    for proxy_var in ("HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy"):
        env.pop(proxy_var, None)
    return env


def extract_json_payload(stdout: str) -> Any:
    if not stdout:
        return None
    start = stdout.find("{")
    if start == -1:
        return None
    try:
        return json.loads(stdout[start:])
    except json.JSONDecodeError:
        return None


def run_wechatsync_doctor(exe: str, bin_dir: str, token: str, ws_port: str) -> Dict[str, Any]:
    """调用 wechatsync doctor --json 获取浏览器扩展连接状态与已登录平台列表。"""
    env = build_clean_env(bin_dir, token, ws_port)
    cmd = [exe, "--timeout", "8000", "doctor", "--json"]
    try:
        res = subprocess.run(
            cmd,
            env=env,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=45,
        )
    except subprocess.TimeoutExpired:
        return {"extensionConnected": False, "error": "doctor 命令超时（45s）", "authenticatedPlatforms": []}
    parsed = extract_json_payload((res.stdout or "").strip())
    if isinstance(parsed, dict):
        return parsed
    return {
        "extensionConnected": False,
        "error": (res.stderr or res.stdout or f"exit={res.returncode}").strip(),
        "authenticatedPlatforms": [],
    }


def extract_auth_ids(doctor_info: Dict[str, Any]) -> Tuple[Set[str], Dict[str, str]]:
    """兼容 doctor --json 返回的字符串数组或对象数组，提取已登录平台 ID 与账号名。"""
    ids: Set[str] = set()
    names: Dict[str, str] = {}
    for item in doctor_info.get("authenticatedPlatforms") or []:
        if isinstance(item, str):
            ids.add(item.lower())
        elif isinstance(item, dict):
            pid = str(item.get("id") or item.get("platform") or "").lower()
            if pid:
                ids.add(pid)
                if item.get("username"):
                    names[pid] = str(item["username"])
    return ids, names


def extract_title_and_strip(md_text: str) -> Tuple[str, str]:
    """剥离 HTML 注释和首个一级标题，返回 (title, body_without_h1)。"""
    cleaned = re.sub(r"<!--.*?-->", "", md_text, flags=re.S).lstrip()
    lines = cleaned.splitlines()
    title = ""
    body_lines = lines
    for idx, line in enumerate(lines):
        stripped = line.strip()
        if not stripped:
            continue
        m = re.match(r"^#\s+(.+)$", stripped)
        if m:
            title = m.group(1).strip()
            body_lines = lines[:idx] + lines[idx + 1 :]
        break
    return title, "\n".join(body_lines).lstrip()


def render_inline_md(text: str) -> str:
    """将单行内联 Markdown（加粗/斜体/行内代码）转为 HTML。"""
    code_slots: List[str] = []

    def stash_code(m: re.Match[str]) -> str:
        code_slots.append(f"<code>{html.escape(m.group(1))}</code>")
        return f"@@CODE{len(code_slots) - 1}@@"

    s = re.sub(r"`([^`]+)`", stash_code, text)
    s = html.escape(s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"\*([^*]+)\*", r"<em>\1</em>", s)
    for idx, snippet in enumerate(code_slots):
        s = s.replace(f"@@CODE{idx}@@", snippet)
    return s


def markdown_to_wechat_html(md_body: str, title: str, summary: str = "") -> str:
    """将规范 Markdown 编译为带品牌内联友好 <style> 的完整 HTML 文档（供 wechatsync juice 内联）。"""
    lines = md_body.splitlines()
    out: List[str] = []
    i = 0
    n = len(lines)

    while i < n:
        line = lines[i]
        stripped = line.strip()

        if not stripped:
            i += 1
            continue

        if stripped.startswith("```"):
            code_lines: List[str] = []
            i += 1
            while i < n and not lines[i].strip().startswith("```"):
                code_lines.append(lines[i])
                i += 1
            i += 1
            out.append(f"<pre><code>{html.escape(chr(10).join(code_lines))}</code></pre>")
            continue

        if re.match(r"^(-{3,}|\*{3,})$", stripped):
            out.append("<hr />")
            i += 1
            continue

        hm = re.match(r"^(#{2,3})\s+(.+)$", stripped)
        if hm:
            lvl = len(hm.group(1))
            out.append(f"<h{lvl}>{render_inline_md(hm.group(2).strip())}</h{lvl}>")
            i += 1
            continue

        im = re.match(r"^!\[([^\]]*)\]\(([^)]+)\)$", stripped)
        if im:
            alt = html.escape(im.group(1))
            src = html.escape(im.group(2).strip())
            out.append(f'<p><img src="{src}" alt="{alt}" /></p>')
            i += 1
            continue

        if stripped.startswith("|") and i + 1 < n and re.match(r"^\|[\s:|-]+\|$", lines[i + 1].strip()):
            headers = [c.strip() for c in stripped.strip("|").split("|")]
            i += 2
            rows: List[List[str]] = []
            while i < n and lines[i].strip().startswith("|"):
                rows.append([c.strip() for c in lines[i].strip().strip("|").split("|")])
                i += 1
            thead = "".join(f"<th>{render_inline_md(h)}</th>" for h in headers)
            tbody_rows = []
            for r in rows:
                tds = "".join(f"<td>{render_inline_md(c)}</td>" for c in r)
                tbody_rows.append(f"<tr>{tds}</tr>")
            out.append(f"<table><thead><tr>{thead}</tr></thead><tbody>{''.join(tbody_rows)}</tbody></table>")
            continue

        if stripped.startswith(">"):
            q_lines: List[str] = []
            while i < n and lines[i].strip().startswith(">"):
                q_lines.append(re.sub(r"^>\s?", "", lines[i].strip()))
                i += 1
            q_html = "".join(f"<p>{render_inline_md(q)}</p>" for q in q_lines if q)
            out.append(f"<blockquote>{q_html}</blockquote>")
            continue

        if re.match(r"^[-*]\s+", stripped):
            items: List[str] = []
            while i < n and re.match(r"^[-*]\s+", lines[i].strip()):
                item_text = re.sub(r"^[-*]\s+", "", lines[i].strip())
                items.append(f"<li>{render_inline_md(item_text)}</li>")
                i += 1
            out.append(f"<ul>{''.join(items)}</ul>")
            continue

        if re.match(r"^\d+\.\s+", stripped):
            items = []
            while i < n and re.match(r"^\d+\.\s+", lines[i].strip()):
                item_text = re.sub(r"^\d+\.\s+", "", lines[i].strip())
                items.append(f"<li>{render_inline_md(item_text)}</li>")
                i += 1
            out.append(f"<ol>{''.join(items)}</ol>")
            continue

        p_lines = [stripped]
        i += 1
        while (
            i < n
            and lines[i].strip()
            and not re.match(r"^(#{1,6}\s|```|>|\||[-*]\s|\d+\.\s|!\[|-{3,}$)", lines[i].strip())
        ):
            p_lines.append(lines[i].strip())
            i += 1
        out.append(f"<p>{render_inline_md('<br/>'.join(p_lines)).replace('&lt;br/&gt;', '<br/>')}</p>")

    meta_desc = f'<meta name="description" content="{html.escape(summary)}" />' if summary else ""
    body_html = "\n".join(out)
    return (
        f"<!DOCTYPE html><html lang='zh-CN'><head><meta charset='UTF-8' />"
        f"<title>{html.escape(title)}</title>{meta_desc}"
        f"<style>{WECHAT_INLINE_CSS}</style></head>"
        f"<body><section>{body_html}</section></body></html>"
    )


def run_wechatsync(
    exe: str,
    bin_dir: str,
    token: str,
    ws_port: str,
    file_path: Path,
    platform: str,
    title: str,
    cover: Path | None,
    dry_run: bool,
) -> dict:
    env = build_clean_env(bin_dir, token, ws_port)
    cmd = [exe, "--timeout", "15000", "sync", str(file_path), "-p", platform, "-t", title, "--json"]
    if cover and cover.exists():
        cmd.extend(["--cover", str(cover)])
    if dry_run:
        cmd.append("--dry-run")

    try:
        res = subprocess.run(
            cmd,
            env=env,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=120,
        )
    except subprocess.TimeoutExpired:
        return {
            "platform": platform,
            "returncode": 124,
            "parsed": None,
            "stdout": "",
            "stderr": "wechatsync sync 超时（120s），请确认 Chrome 已打开并启用文章同步助手扩展。",
        }

    stdout = (res.stdout or "").strip()
    stderr = (res.stderr or "").strip()
    parsed = extract_json_payload(stdout)
    return {
        "platform": platform,
        "returncode": res.returncode,
        "parsed": parsed,
        "stdout": stdout,
        "stderr": stderr,
    }


def extract_draft_url(parsed: Any) -> str:
    if not isinstance(parsed, dict):
        return ""
    for item in parsed.get("results") or []:
        if isinstance(item, dict):
            url = item.get("postUrl") or item.get("editUrl") or item.get("draftUrl")
            if url:
                return str(url)
    return ""


def copy_to_clipboard(text: str) -> bool:
    try:
        if os.name == "nt":
            subprocess.run(["clip"], input=text.encode("utf-16-le"), check=True)
            return True
        if sys.platform == "darwin":
            subprocess.run(["pbcopy"], input=text.encode("utf-8"), check=True)
            return True
    except Exception:
        return False
    return False


def open_xhs_helper(xhs_dir: Path, clean_body: str) -> None:
    copied = copy_to_clipboard(clean_body)
    if copied:
        print("  [CLIPBOARD] 已将纯净小红书正文复制到剪贴板（可直接 Ctrl+V 粘贴）")
    try:
        if os.name == "nt":
            os.startfile(str(xhs_dir))  # type: ignore[attr-defined]
        elif sys.platform == "darwin":
            subprocess.Popen(["open", str(xhs_dir)])
        webbrowser.open(XHS_IMAGE_PUBLISH_URL)
        print(f"  [OPEN] 已打开本地卡片文件夹：{xhs_dir}")
        print(f"  [OPEN] 已打开小红书图文发布页：{XHS_IMAGE_PUBLISH_URL}")
    except Exception as exc:
        print(f"  [WARN] 自动打开浏览器/文件夹失败：{exc}")


def resolve_platforms(arg_platforms: str, post_dir: Path) -> List[str]:
    if arg_platforms.strip().lower() != "auto":
        return [p.strip().lower() for p in arg_platforms.split(",") if p.strip()]
    auto_list: List[str] = []
    if (post_dir / "wechat.md").exists():
        auto_list.append("weixin")
    if (post_dir / "zhihu.md").exists():
        auto_list.append("zhihu")
    if (post_dir / "xhs" / "copy.md").exists():
        auto_list.append("xiaohongshu")
    return auto_list


def main() -> int:
    parser = argparse.ArgumentParser(description="全自动质检、出图并同步多平台草稿箱（基于 WechatSync v2）")
    parser.add_argument("post_dir", help="文章目录，例如 posts/2026-01-hello-mirrorpress")
    parser.add_argument(
        "-p",
        "--platforms",
        default="auto",
        help="目标平台（逗号分隔），默认 auto（按文件自动路由：有 zhihu.md 则推知乎，随笔自动跳过）",
    )
    parser.add_argument(
        "--xhs-mode",
        choices=["auto", "image", "article", "skip"],
        default="auto",
        help="小红书模式：auto（有 3:4 卡片走原生图文 target=image，无卡片走长文草稿）| image | article | skip",
    )
    parser.add_argument("--open-xhs", action="store_true", help="小红书 image 模式下自动打开卡片目录 + 发布页并复制正文")
    parser.add_argument("--check-only", action="store_true", help="仅做合规质检与各平台登录态体检，不推送草稿")
    parser.add_argument("--skip-auth-check", action="store_true", help="跳过推送前 wechatsync doctor 登录态预检")
    parser.add_argument("--render", action="store_true", help="推送前强制重新执行 render_post.py 生成图片")
    parser.add_argument("--dry-run", action="store_true", help="演练模式，不实际推送到草稿箱")
    args = parser.parse_args()

    post_dir = Path(args.post_dir).resolve()
    if not post_dir.exists():
        print(f"[ERROR] 找不到文章目录：{post_dir}")
        return 1

    brand = brand_config.load_brand()
    cards_json_path = post_dir / "xhs" / "cards.json"
    cards_cfg: Dict[str, Any] = (
        json.loads(cards_json_path.read_text(encoding="utf-8-sig")) if cards_json_path.exists() else {}
    )

    # 1. 合规与隐私强校验
    issues = check_post.check_post_dir(post_dir)
    errors = [i for i in issues if i.level == "ERROR"]
    warns = [i for i in issues if i.level == "WARN"]
    if errors:
        print("[ABORT] 发现红线或隐私错误，已阻止推送：")
        for err in errors:
            print(f"  - [{err.scope}] {err.message}")
        return 1
    print(f"[OK] 合规与隐私质检通过（0 红线错误，{len(warns)} 项提醒）")

    # 2. 解析目标平台与小红书模式
    platforms = resolve_platforms(args.platforms, post_dir)
    card_pngs = sorted((post_dir / "xhs").glob("card-*.png"))
    xhs_mode = args.xhs_mode
    if xhs_mode == "auto":
        xhs_mode = "image" if (card_pngs or cards_cfg.get("cards")) else "article"

    print(f"[PLAN] 路由平台：{', '.join(platforms)}（小红书模式：{xhs_mode}）")

    # 3. 加载 Token 与 CLI
    dotenv = load_dotenv()
    token = os.environ.get("WECHATSYNC_TOKEN") or dotenv.get("WECHATSYNC_TOKEN", "")
    ws_port = os.environ.get("SYNC_WS_PORT") or dotenv.get("SYNC_WS_PORT", "9527")
    if not token and not args.dry_run:
        print("[ERROR] 未找到 WECHATSYNC_TOKEN，请先写入仓库根目录 .env 文件（参考 .env.example）")
        return 1

    exe, bin_dir = find_wechatsync()

    # 4. 推送前登录态体检（dry-run 默认不强制联网检查；check-only 必检）
    ws_target_platforms = [p for p in platforms if not (p == "xiaohongshu" and xhs_mode in {"image", "skip"})]
    auth_ids: Set[str] = set()
    auth_names: Dict[str, str] = {}
    doctor_checked = False
    extension_connected = True

    if args.check_only or (not args.dry_run and not args.skip_auth_check and ws_target_platforms):
        print("[INFO] 正在体检本地 Chrome「文章同步助手」连接与登录态...")
        doc = run_wechatsync_doctor(exe, bin_dir, token, ws_port)
        doctor_checked = True
        extension_connected = bool(doc.get("extensionConnected"))
        auth_ids, auth_names = extract_auth_ids(doc)
        if extension_connected:
            print(f"  [OK] Chrome 扩展已连接（端口 {ws_port}，已登录平台数：{len(auth_ids)}）")
            for p in ws_target_platforms:
                if p in auth_ids:
                    uname = f" ({auth_names[p]})" if p in auth_names else ""
                    print(f"    ✓ {p}{uname}")
                else:
                    login_url = PLATFORM_LOGIN_URLS.get(p, "")
                    print(f"    ✗ {p} 未登录或 Cookie 已过期 → 请在 Chrome 登录：{login_url}")
        else:
            err_msg = doc.get("error") or "请确认 Chrome 已打开且「文章同步助手」扩展已开启同步桥接"
            print(f"  [WARN] Chrome 扩展未连接：{err_msg}")

    if args.check_only:
        if not extension_connected:
            return 1
        missing = [p for p in ws_target_platforms if p not in auth_ids]
        return 1 if missing else 0

    # 5. 按需渲染图片（含 assets/*.html 架构图）
    need_render = (
        args.render
        or not (post_dir / "assets" / "cover-wechat.png").exists()
        or (cards_cfg.get("cards") and not card_pngs)
    )
    if need_render:
        print("[INFO] 正在渲染架构图、封面与小红书 3:4 卡片...")
        r = subprocess.run([sys.executable, str(REPO_ROOT / "scripts" / "render_post.py"), str(post_dir)])
        if r.returncode != 0:
            print("[ERROR] 出图渲染失败，终止推送")
            return r.returncode
        card_pngs = sorted((post_dir / "xhs").glob("card-*.png"))

    # 6. 逐平台推送草稿
    temp_files: List[Path] = []
    all_ok = True
    draft_urls: Dict[str, str] = {}
    xhs_summary_info: Dict[str, Any] = {}

    try:
        for plat in platforms:
            if plat == "xiaohongshu":
                if xhs_mode == "skip":
                    print("\n>>> [小红书] 已按 --xhs-mode skip 跳过")
                    continue

                copy_raw = (post_dir / "xhs" / "copy.md").read_text(encoding="utf-8-sig").strip()
                copy_lines = copy_raw.splitlines()
                xhs_title = str(cards_cfg.get("xhs_title", "")).strip()
                if not xhs_title:
                    xhs_title = (copy_lines[0].strip() if copy_lines else post_dir.name)[:20]
                if len(xhs_title) > 20:
                    xhs_title = xhs_title[:20]
                clean_body = "\n".join(copy_lines[1:]).strip() if len(copy_lines) > 1 else copy_raw
                xhs_summary_info = {
                    "title": xhs_title,
                    "clean_body": clean_body,
                    "cards": card_pngs,
                    "mode": xhs_mode,
                }

                if xhs_mode == "image":
                    print(f"\n>>> [小红书 · 原生多图模式] 跳过白框长文笔记，保留全屏暗黑 3:4 卡片（共 {len(card_pngs)} 张）")
                    print(f"  标题（{len(xhs_title)}/20 字）：{xhs_title}")
                    print(f"  图片目录：{post_dir / 'xhs'}")
                    print(f"  图文发布页：{XHS_IMAGE_PUBLISH_URL}")
                    if args.open_xhs and not args.dry_run:
                        open_xhs_helper(post_dir / "xhs", clean_body)
                    else:
                        print("  快捷提示：加 --open-xhs 可一键打开图片文件夹 + 发布页并复制纯净正文")
                    continue

                # article 模式走 WechatSync
                if doctor_checked and (not extension_connected or plat not in auth_ids) and not args.dry_run:
                    all_ok = False
                    print(f"\n>>> [小红书 · 长文模式] 跳过：{plat} 未连接或未登录（{PLATFORM_LOGIN_URLS['xiaohongshu']}）")
                    continue
                img_lines = "\n\n".join(f"![卡片 {idx}](xhs/{p.name})" for idx, p in enumerate(card_pngs, start=1))
                xhs_md = f"{clean_body}\n\n{img_lines}\n"
                tmp_xhs = post_dir / ".tmp-xhs-bundle.md"
                tmp_xhs.write_text(xhs_md, encoding="utf-8")
                temp_files.append(tmp_xhs)
                cover = card_pngs[0] if card_pngs else None
                print(f"\n>>> [小红书 · 长文草稿] 正在推送（标题 {len(xhs_title)} 字）：{xhs_title}")
                res = run_wechatsync(exe, bin_dir, token, ws_port, tmp_xhs, "xiaohongshu", xhs_title, cover, args.dry_run)

            elif plat == "weixin":
                if doctor_checked and (not extension_connected or plat not in auth_ids) and not args.dry_run:
                    all_ok = False
                    print(f"\n>>> [微信公众号] 跳过：未连接或 Cookie 已过期 → 请在 Chrome 登录 {PLATFORM_LOGIN_URLS['weixin']}")
                    continue
                w_md = post_dir / "wechat.md"
                title, body = extract_title_and_strip(w_md.read_text(encoding="utf-8-sig"))
                summary = str(cards_cfg.get("wechat_summary", "")).strip()
                styled_html = markdown_to_wechat_html(body, title or post_dir.name, summary=summary)
                tmp_html = post_dir / ".tmp-wechat-styled.html"
                tmp_html.write_text(styled_html, encoding="utf-8")
                temp_files.append(tmp_html)
                cover = post_dir / "assets" / "cover-wechat.png"
                print(f"\n>>> [微信公众号] 正在推送带专属样式的草稿：{title}")
                res = run_wechatsync(exe, bin_dir, token, ws_port, tmp_html, "weixin", title, cover, args.dry_run)

            elif plat == "zhihu":
                z_md = post_dir / "zhihu.md"
                if not z_md.exists():
                    print("\n>>> [知乎专栏] 未找到 zhihu.md，已自动跳过")
                    continue
                if doctor_checked and (not extension_connected or plat not in auth_ids) and not args.dry_run:
                    all_ok = False
                    print(f"\n>>> [知乎专栏] 跳过：未连接或未登录 → 请在 Chrome 登录 {PLATFORM_LOGIN_URLS['zhihu']}")
                    continue
                title, body = extract_title_and_strip(z_md.read_text(encoding="utf-8-sig"))
                tmp_md = post_dir / ".tmp-zhihu-clean.md"
                tmp_md.write_text(body, encoding="utf-8")
                temp_files.append(tmp_md)
                cover = post_dir / "assets" / "cover-zhihu.png"
                print(f"\n>>> [知乎专栏] 正在推送草稿：{title}")
                res = run_wechatsync(exe, bin_dir, token, ws_port, tmp_md, "zhihu", title, cover, args.dry_run)

            else:
                if doctor_checked and (not extension_connected or plat not in auth_ids) and not args.dry_run:
                    all_ok = False
                    print(f"\n>>> [{plat}] 跳过：未连接或未登录")
                    continue
                src_md = post_dir / "zhihu.md" if (post_dir / "zhihu.md").exists() else post_dir / "source.md"
                title, body = extract_title_and_strip(src_md.read_text(encoding="utf-8-sig"))
                tmp_md = post_dir / f".tmp-{plat}.md"
                tmp_md.write_text(body, encoding="utf-8")
                temp_files.append(tmp_md)
                cover = post_dir / "assets" / "cover-zhihu.png"
                print(f"\n>>> [{plat}] 正在推送草稿：{title}")
                res = run_wechatsync(exe, bin_dir, token, ws_port, tmp_md, plat, title, cover, args.dry_run)

            if res["returncode"] == 0:
                print(f"  [SUCCESS] {plat} 推送成功")
                url = extract_draft_url(res["parsed"])
                if url:
                    draft_urls[plat] = url
                    print(f"  草稿编辑页：{url}")
                elif res["parsed"]:
                    print("  " + json.dumps(res["parsed"], ensure_ascii=False)[:400])
            else:
                all_ok = False
                print(f"  [FAILED] {plat} exit={res['returncode']}")
                if res["stdout"]:
                    print("  stdout:", res["stdout"][:500])
                if res["stderr"]:
                    print("  stderr:", res["stderr"][:500])
    finally:
        for tf in temp_files:
            tf.unlink(missing_ok=True)

    # 7. 打印 15 秒人工终审清单
    print("\n================ 15 秒人工终审清单 ================")
    if "weixin" in platforms:
        w_url = draft_urls.get("weixin", "https://mp.weixin.qq.com/（草稿箱）")
        w_col = cards_cfg.get("wechat_collection") or "按题材选择"
        w_sum = cards_cfg.get("wechat_summary") or "（可选填摘要）"
        print(f"1. [微信公众号] {w_url}")
        print(f"   - 声明原创 + 选合集「{w_col}」 + 摘要：{w_sum}")
    if "zhihu" in platforms and (post_dir / "zhihu.md").exists():
        z_url = draft_urls.get("zhihu", "https://zhuanlan.zhihu.com/write")
        z_topics = " / ".join(cards_cfg.get("zhihu_topics") or []) or "待选 3–5 个话题"
        print(f"2. [知乎专栏] {z_url}")
        print(f"   - 手动传封面：{post_dir / 'assets' / 'cover-zhihu.png'}")
        print(f"   - 选专栏「{brand.get('zhihu_column', '')}」+ 话题：{z_topics}")
    if xhs_summary_info.get("mode") == "image":
        print(f"3. [小红书图文] {XHS_IMAGE_PUBLISH_URL}")
        print(f"   - 拖入 {len(xhs_summary_info['cards'])} 张卡片：{post_dir / 'xhs'}")
        print(f"   - 标题（{len(xhs_summary_info['title'])}/20 字）：{xhs_summary_info['title']}")
        print(f"   - 正文已去重复标题，可打开 {post_dir / 'preview.html'} 一键复制或追加 --open-xhs")
    if (post_dir / "extra-channels.md").exists():
        print(f"4. [开源周刊自荐] 预览提交命令：uv run --python 3.11 python scripts/submit_opensource.py {args.post_dir}")
    print("===================================================\n")

    if all_ok:
        print("[DONE] 流程完成！请在上方草稿箱人工核验后手动点击发布。")
        return 0
    print("[WARN] 部分平台未登录或推送异常，请在 Chrome 登录后单独补推（如 -p weixin）。")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
