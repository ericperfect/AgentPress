#!/usr/bin/env python3
"""
发布前三平台合规与隐私自动质检脚本（纯标准库，零依赖）。

用法：
    uv run --python 3.11 python scripts/check_post.py posts/2026-01-hello-mirrorpress
"""

from __future__ import annotations

import json
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import List, Tuple

REPO_ROOT = Path(__file__).resolve().parent.parent

# 小红书绝对红线（正文、标题、卡片文字均严禁出现）
XHS_URL_RE = re.compile(
    r"(https?://\S+|www\.\S+|\b[\w-]+\.(com|cn|org|io|dev|net|ai|me)\b)",
    re.IGNORECASE,
)
XHS_FORBIDDEN_WORDS = [
    "微信",
    "公众号",
    "vx",
    "v信",
    "加我",
    "私信领",
    "私信发",
    "主页领",
    "扫码",
    "二维码",
    "关注同名",
    "公号",
    "微信号",
]

# 油腻营销禁用词提醒
HYPE_WORDS = ["震惊", "吊打", "10倍效率", "彻底颠覆", "全网最强"]

# 公众号正文不可点击的 Markdown 外部链接（排除图片 ![...](...) 与本地相对链接）
WECHAT_EXT_LINK_RE = re.compile(r"(?<!!)\[([^\]]+)\]\((https?://[^)]+)\)")

# 通用隐私与本机路径泄露检测
LOCAL_PATH_RE = re.compile(r"([A-Za-z]:\\(?:Users|Documents)|/Users/[A-Za-z0-9_.-]+/|/home/[A-Za-z0-9_.-]+/)")
PRIVATE_IP_RE = re.compile(
    r"\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b"
)
SECRET_RE = re.compile(r"\b(sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|Bearer\s+[A-Za-z0-9._-]{16,})\b")

# Markdown 图片链接匹配
MD_IMG_RE = re.compile(r"!\[[^\]]*\]\(([^)]+)\)")


@dataclass
class Issue:
    level: str  # "ERROR" | "WARN" | "INFO"
    scope: str
    message: str


def load_custom_blocklist() -> List[str]:
    """读取本机私有隐私词表（.privacy-blocklist.txt，不入 Git）。"""
    path = REPO_ROOT / ".privacy-blocklist.txt"
    if not path.exists():
        return []
    words: List[str] = []
    for raw in path.read_text(encoding="utf-8-sig").splitlines():
        line = raw.strip()
        if line and not line.startswith("#"):
            words.append(line)
    return words


def count_readable_words(text: str) -> int:
    """按「汉字 + 英文/数字词」统计真实阅读字数，排除 HTML 注释与 Markdown 符号干扰。"""
    cleaned = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    cjk_chars = len(re.findall(r"[\u4e00-\u9fff]", cleaned))
    latin_words = len(re.findall(r"[A-Za-z0-9_]+", cleaned))
    return cjk_chars + latin_words


def flatten_json_strings(obj: object) -> List[Tuple[str, str]]:
    """提取 cards.json 中所有面向小红书读者的字符串字段。"""
    results: List[Tuple[str, str]] = []

    def walk(node: object, path: str) -> None:
        if isinstance(node, dict):
            for k, v in node.items():
                if k in {"type", "width", "height", "id", "post_type"}:
                    continue
                walk(v, f"{path}.{k}" if path else str(k))
        elif isinstance(node, list):
            for idx, item in enumerate(node):
                walk(item, f"{path}[{idx}]")
        elif isinstance(node, str) and node.strip():
            results.append((path, node))

    walk(obj, "")
    return results


def scan_privacy(text: str, rel_name: str, blocklist: List[str], issues: List[Issue]) -> None:
    if LOCAL_PATH_RE.search(text):
        issues.append(Issue("ERROR", rel_name, "疑似包含本机绝对路径（如 C:\\Users\\...），请脱敏为通用路径"))
    if SECRET_RE.search(text):
        issues.append(Issue("ERROR", rel_name, "疑似包含真实密钥或 Bearer Token，请立即替换为占位符"))
    for ip_match in PRIVATE_IP_RE.findall(text):
        if not ip_match.startswith("192.168.1."):
            issues.append(Issue("WARN", rel_name, f"检测到疑似内网 IP（{ip_match}），请确认是否为示例地址"))
    lower = text.lower()
    for word in blocklist:
        if word.lower() in lower:
            issues.append(Issue("ERROR", rel_name, "命中自定义隐私词表（.privacy-blocklist.txt）：请移除敏感词"))


def scan_hype_words(text: str, rel_name: str, issues: List[Issue]) -> None:
    cleaned = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    for word in HYPE_WORDS:
        if word in cleaned:
            issues.append(Issue("WARN", rel_name, f"检测到营销词汇「{word}」，建议换用更克制的工程表述"))


def check_images(md_path: Path, post_dir: Path, issues: List[Issue]) -> None:
    text = md_path.read_text(encoding="utf-8-sig")
    rel_name = md_path.relative_to(post_dir).as_posix()
    for raw_target in MD_IMG_RE.findall(text):
        target = raw_target.strip().split()[0]
        if target.startswith(("http://", "https://", "data:")):
            continue
        resolved = (md_path.parent / target).resolve()
        if not resolved.exists():
            issues.append(Issue("ERROR", rel_name, f"图片文件不存在（断链）：{target}"))


def check_post_dir(post_dir: Path) -> List[Issue]:
    issues: List[Issue] = []
    blocklist = load_custom_blocklist()

    if not post_dir.exists() or not post_dir.is_dir():
        return [Issue("ERROR", "目录", f"找不到文章目录：{post_dir}")]

    source_md = post_dir / "source.md"
    wechat_md = post_dir / "wechat.md"
    zhihu_md = post_dir / "zhihu.md"
    xhs_copy = post_dir / "xhs" / "copy.md"
    xhs_cards = post_dir / "xhs" / "cards.json"

    cards_data = None
    post_type = "tech"
    if xhs_cards.exists():
        try:
            cards_data = json.loads(xhs_cards.read_text(encoding="utf-8-sig"))
            post_type = cards_data.get("post_type", "tech")
        except json.JSONDecodeError as exc:
            issues.append(Issue("ERROR", "xhs/cards.json", f"JSON 格式解析失败：{exc}"))

    for required in (source_md, wechat_md, xhs_copy, xhs_cards):
        if not required.exists():
            issues.append(Issue("WARN", required.relative_to(post_dir).as_posix(), "文件尚未生成"))

    if not zhihu_md.exists():
        if post_type == "essay":
            issues.append(Issue("INFO", "zhihu.md", "个人感想题材（essay）已按规则跳过知乎"))
        else:
            issues.append(Issue("INFO", "zhihu.md", "未包含知乎版（如仅发公众号+小红书可忽略）"))

    # 1. 全文件隐私扫描 + 营销词检测 + 图片断链检查
    for md_file in (source_md, wechat_md, zhihu_md, xhs_copy):
        if md_file.exists():
            content = md_file.read_text(encoding="utf-8-sig")
            rel = md_file.relative_to(post_dir).as_posix()
            scan_privacy(content, rel, blocklist, issues)
            scan_hype_words(content, rel, issues)
            check_images(md_file, post_dir, issues)

    # 2. 微信公众号外链与关键词回复引导检查
    if wechat_md.exists():
        w_text = wechat_md.read_text(encoding="utf-8-sig")
        ext_links = WECHAT_EXT_LINK_RE.findall(w_text)
        if ext_links:
            sample = ", ".join(f"[{t}]({u})" for t, u in ext_links[:3])
            issues.append(
                Issue(
                    "ERROR",
                    "wechat.md",
                    f"公众号正文包含 {len(ext_links)} 处不可点击外链（例如：{sample}），请改为纯文本或文末参考链接",
                )
            )
        if "回复" not in w_text:
            issues.append(Issue("WARN", "wechat.md", "未检测到文末「后台回复关键词」引流提示，建议补充"))
        w_words = count_readable_words(w_text)
        if w_words > 2800:
            issues.append(
                Issue(
                    "WARN",
                    "wechat.md",
                    f"公众号正文约 {w_words} 字，偏长可能影响手机端完读率，建议适度精炼冗余段落",
                )
            )

    # 3. 小红书文案绝对红线检查
    if xhs_copy.exists():
        c_text = xhs_copy.read_text(encoding="utf-8-sig")
        urls = XHS_URL_RE.findall(c_text)
        if urls:
            issues.append(Issue("ERROR", "xhs/copy.md", f"小红书正文严禁出现网址或域名：{urls[0][0]}"))
        lower_c = c_text.lower()
        for word in XHS_FORBIDDEN_WORDS:
            if word in lower_c:
                issues.append(Issue("ERROR", "xhs/copy.md", f"小红书正文命中高危导流禁词：「{word}」"))

        clean_words = count_readable_words(c_text)
        if clean_words > 650:
            issues.append(Issue("WARN", "xhs/copy.md", f"小红书正文偏长（约 {clean_words} 字），建议精简到 200–450 字"))
        tags = re.findall(r"#[^\s#]+", c_text)
        if len(tags) < 3:
            issues.append(Issue("WARN", "xhs/copy.md", f"仅检测到 {len(tags)} 个 #标签，建议补充至 5–8 个精准标签"))

    # 4. 小红书卡片 JSON 红线 & 标题长度检查
    if cards_data is not None:
        raw_json = xhs_cards.read_text(encoding="utf-8-sig")
        scan_privacy(raw_json, "xhs/cards.json", blocklist, issues)

        xhs_title = str(cards_data.get("xhs_title", "")).strip()
        if not xhs_title:
            issues.append(Issue("WARN", "xhs/cards.json", "建议补充 xhs_title（≤20 字小红书专属短标题）"))
        elif len(xhs_title) > 20:
            issues.append(
                Issue("ERROR", "xhs/cards.json (xhs_title)", f"小红书标题超长（{len(xhs_title)} 字，平台硬上限 20 字）：{xhs_title}")
            )
        else:
            if XHS_URL_RE.search(xhs_title):
                issues.append(Issue("ERROR", "xhs/cards.json (xhs_title)", "小红书标题严禁出现网址或域名"))
            for word in XHS_FORBIDDEN_WORDS:
                if word in xhs_title.lower():
                    issues.append(Issue("ERROR", "xhs/cards.json (xhs_title)", f"小红书标题命中禁词：「{word}」"))

        cards = cards_data.get("cards", [])
        if not cards:
            issues.append(Issue("WARN", "xhs/cards.json", "cards 数组为空，尚未定义小红书卡片"))
        for field_path, val in flatten_json_strings(cards):
            urls = XHS_URL_RE.findall(val)
            if urls:
                issues.append(
                    Issue("ERROR", f"xhs/cards.json ({field_path})", f"小红书卡片严禁出现网址或域名：{urls[0][0]}")
                )
            lower_val = val.lower()
            for word in XHS_FORBIDDEN_WORDS:
                if word in lower_val:
                    issues.append(
                        Issue("ERROR", f"xhs/cards.json ({field_path})", f"小红书卡片命中高危导流禁词：「{word}」")
                    )

    return issues


def main() -> int:
    if len(sys.argv) < 2:
        print("用法: uv run --python 3.11 python scripts/check_post.py posts/<slug>")
        return 2

    post_dir = Path(sys.argv[1]).resolve()
    issues = check_post_dir(post_dir)

    errors = [i for i in issues if i.level == "ERROR"]
    warns = [i for i in issues if i.level == "WARN"]
    infos = [i for i in issues if i.level == "INFO"]

    print(f"\n=== 质检报告：{post_dir.name} ===")
    if not errors and not warns:
        for item in infos:
            print(f"[INFO ] ({item.scope}) {item.message}")
        print("[PASS] 全部合规与隐私检查通过，零违规、零警告！")
        return 0

    for item in errors:
        print(f"[ERROR] ({item.scope}) {item.message}")
    for item in warns:
        print(f"[WARN ] ({item.scope}) {item.message}")
    for item in infos:
        print(f"[INFO ] ({item.scope}) {item.message}")

    print(f"\n汇总：{len(errors)} 项红线错误，{len(warns)} 项优化提醒。")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
