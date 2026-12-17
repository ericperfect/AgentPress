#!/usr/bin/env python3
"""
开源项目顺手分发助手（阮一峰《科技爱好者周刊》GitHub Issue + HelloGitHub）。

安全铁律：
- 默认仅执行演练预览（--dry-run），绝不擅自向第三方公开仓库提交 Issue！
- 必须由作者人工复核内容后，显式追加 --confirm 参数才会调用 gh issue create。

用法：
    uv run --python 3.11 python scripts/submit_opensource.py posts/2026-01-hello-mirrorpress
    uv run --python 3.11 python scripts/submit_opensource.py posts/2026-01-hello-mirrorpress --confirm
"""

from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Tuple


def parse_extra_channels(md_text: str) -> Tuple[str, str, str]:
    """解析 extra-channels.md，返回 (ruanyf_title, ruanyf_body, hellogithub_section)。"""
    # 1. 阮一峰周刊标题（兼容 **标题建议**： 与 标题建议：）
    title_match = re.search(r"标题建议(?:\*\*)?\s*[：:]\s*`([^`]+)`", md_text)
    ruanyf_title = title_match.group(1).strip() if title_match else ""

    # 2. 阮一峰周刊正文（Section 1 下第一个 markdown 代码块）
    sec1_match = re.search(r"##\s*1\..*?(?=##\s*2\.|\Z)", md_text, flags=re.S)
    ruanyf_body = ""
    if sec1_match:
        code_match = re.search(r"```(?:markdown|md)?\s*\n(.*?)\n```", sec1_match.group(0), flags=re.S)
        if code_match:
            ruanyf_body = code_match.group(1).strip()

    # 3. HelloGitHub 段落
    sec2_match = re.search(r"##\s*2\..*?(?=##\s*3\.|\Z)", md_text, flags=re.S)
    hellogithub_sec = sec2_match.group(0).strip() if sec2_match else ""

    return ruanyf_title, ruanyf_body, hellogithub_sec


def find_gh() -> str:
    candidates = [
        r"C:\Program Files\GitHub CLI\gh.exe",
        r"C:\Program Files (x86)\GitHub CLI\gh.exe",
    ]
    for path in candidates:
        if os.path.exists(path):
            return path
    found = shutil.which("gh")
    return found or ""


def main() -> int:
    parser = argparse.ArgumentParser(description="开源项目外部渠道（阮一峰周刊 / HelloGitHub）自荐助手")
    parser.add_argument("post_dir", help="文章目录，例如 posts/2026-01-hello-mirrorpress")
    parser.add_argument(
        "--confirm",
        action="store_true",
        help="确认执行实际提交（调用 gh issue create 向 ruanyf/weekly 提交自荐 Issue）；不加此参数默认仅预览",
    )
    parser.add_argument(
        "--proxy",
        default=os.environ.get("HTTPS_PROXY") or os.environ.get("HTTP_PROXY") or "",
        help="可选 HTTP/HTTPS 代理（例如 http://127.0.0.1:7890）",
    )
    args = parser.parse_args()

    post_dir = Path(args.post_dir).resolve()
    extra_md = post_dir / "extra-channels.md"
    if not extra_md.exists():
        print(f"[ERROR] 找不到 {extra_md}（仅 opensource 题材文章包含该文件）")
        return 1

    text = extra_md.read_text(encoding="utf-8-sig")
    title, body, hg_sec = parse_extra_channels(text)

    if not title or not body:
        print("[ERROR] 未能从 extra-channels.md 解析出阮一峰周刊的「标题建议」或 markdown 正文块。")
        return 1

    print("=== 1. 阮一峰《科技爱好者周刊》GitHub Issue 自荐 ===")
    print("目标仓库：ruanyf/weekly")
    print(f"Issue 标题：{title}")
    print("--- Issue 正文预览 ---")
    print(body)
    print("----------------------")

    if hg_sec:
        print("\n=== 2. HelloGitHub 自荐参考（需网页登录提交） ===")
        print("投稿入口：https://hellogithub.com/")
        for line in hg_sec.splitlines()[1:10]:
            if line.strip():
                print(" ", line)

    if not args.confirm:
        print("\n[DRY-RUN] 当前为安全预览模式，尚未向任何第三方仓库提交。")
        print("如确认无误，请运行以下命令正式提交阮一峰周刊自荐 Issue：")
        print(f"  uv run --python 3.11 python scripts/submit_opensource.py {args.post_dir} --confirm")
        return 0

    gh = find_gh()
    if not gh:
        print("[ERROR] 未找到 GitHub CLI (gh)，请先安装并执行 gh auth login。")
        return 1

    env = os.environ.copy()
    if args.proxy:
        env["HTTP_PROXY"] = args.proxy
        env["HTTPS_PROXY"] = args.proxy

    cmd = [gh, "issue", "create", "--repo", "ruanyf/weekly", "--title", title, "--body", body]
    print("\n[RUN] 正在向 ruanyf/weekly 创建自荐 Issue...")
    res = subprocess.run(cmd, env=env, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if res.returncode != 0:
        print(f"[FAILED] gh issue create 失败 (exit={res.returncode})")
        if res.stderr:
            print(res.stderr.strip())
        return res.returncode

    print("[SUCCESS] 已提交阮一峰周刊自荐 Issue：")
    print(" ", res.stdout.strip())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
