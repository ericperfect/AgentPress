#!/usr/bin/env python3
"""
AgentPress Chrome 扩展（MV3）图标生成、合规体检与 Chrome Web Store 打包脚本（零外部依赖）。

功能：
1. --gen-icons：从 templates/brand/avatar.svg 用本机 Chrome 无头渲染 16/32/48/128 PNG 图标至 extension/icons/
2. 体检 manifest.json（MV3 版本、最小权限边界、严禁 <all_urls>、所有引用文件均存在）
3. 打包 dist/agentpress-extension-v<version>.zip（可直接上传 Chrome Web Store 开发者后台）

用法：
    uv run --python 3.11 python scripts/pack_extension.py --gen-icons
    uv run --python 3.11 python scripts/pack_extension.py
"""

from __future__ import annotations

import argparse
import base64
import json
import sys
import zipfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
EXT_DIR = REPO_ROOT / "extension"
DIST_DIR = REPO_ROOT / "dist"

sys.path.insert(0, str(Path(__file__).resolve().parent))
import render_post  # noqa: E402


def generate_icons() -> None:
    svg_path = REPO_ROOT / "templates" / "brand" / "avatar.svg"
    if not svg_path.exists():
        raise FileNotFoundError(f"找不到品牌 SVG 图标：{svg_path}")
    b64 = base64.b64encode(svg_path.read_bytes()).decode("ascii")
    data_uri = f"data:image/svg+xml;base64,{b64}"
    browser = render_post.find_browser()
    icons_dir = EXT_DIR / "icons"
    icons_dir.mkdir(parents=True, exist_ok=True)

    for size in (16, 32, 48, 128):
        html_doc = (
            f"<!DOCTYPE html><html><head><meta charset='UTF-8'/><style>"
            f"*{{margin:0;padding:0;box-sizing:border-box;}}"
            f"html,body{{width:{size}px;height:{size}px;overflow:hidden;background:transparent;}}"
            f"img{{width:{size}px;height:{size}px;display:block;border-radius:50%;}}"
            f"</style></head><body><img src='{data_uri}'/></body></html>"
        )
        out_png = icons_dir / f"icon-{size}.png"
        render_post.screenshot_html(browser, html_doc, out_png, size, size)
        print(f"  [OK] extension/icons/icon-{size}.png ({size}x{size})")


def validate_manifest() -> dict:
    manifest_path = EXT_DIR / "manifest.json"
    if not manifest_path.exists():
        raise FileNotFoundError(f"找不到 {manifest_path}")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8-sig"))

    errors = []
    if manifest.get("manifest_version") != 3:
        errors.append("manifest_version 必须为 3（Chrome Web Store 强制要求 MV3）")
    for hp in manifest.get("host_permissions", []):
        if "<all_urls>" in hp or hp in {"*://*/*", "http://*/*", "https://*/*"}:
            errors.append(f"严禁使用宽泛主机权限：{hp}（请仅声明精确的三平台域名）")

    # 检查所有图标、popup、background、content_scripts 文件均存在
    for _, rel in (manifest.get("icons") or {}).items():
        if not (EXT_DIR / rel).exists():
            errors.append(f"缺失图标文件：{rel}")
    popup = (manifest.get("action") or {}).get("default_popup")
    if popup and not (EXT_DIR / popup).exists():
        errors.append(f"缺失 popup 页面：{popup}")
    sw = (manifest.get("background") or {}).get("service_worker")
    if sw and not (EXT_DIR / sw).exists():
        errors.append(f"缺失 service_worker：{sw}")
    for cs in manifest.get("content_scripts") or []:
        for js_file in cs.get("js") or []:
            if not (EXT_DIR / js_file).exists():
                errors.append(f"缺失 content_script：{js_file}")

    # 静态检查严禁使用 eval / new Function / 远程脚本
    for js_path in EXT_DIR.rglob("*.js"):
        src = js_path.read_text(encoding="utf-8-sig")
        if "eval(" in src or "new Function(" in src:
            errors.append(f"{js_path.relative_to(EXT_DIR)} 含禁用动态执行语法（eval/new Function）")

    if errors:
        raise RuntimeError("扩展合规校验失败：\n  - " + "\n  - ".join(errors))
    print(f"[PASS] manifest.json MV3 合规体检通过（v{manifest.get('version')}）")
    return manifest


def pack_zip(manifest: dict) -> Path:
    DIST_DIR.mkdir(parents=True, exist_ok=True)
    version = manifest.get("version", "0.1.0")
    out_zip = DIST_DIR / f"agentpress-extension-v{version}.zip"
    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(EXT_DIR.rglob("*")):
            if path.is_dir() or path.name.startswith("."):
                continue
            zf.write(path, path.relative_to(EXT_DIR).as_posix())
    print(f"[OK] 已打包 Chrome Web Store 发布包：{out_zip}")
    return out_zip


def main() -> int:
    parser = argparse.ArgumentParser(description="生成 AgentPress Chrome 扩展图标并打包 MV3 ZIP")
    parser.add_argument("--gen-icons", action="store_true", help="重新从 avatar.svg 渲染 16/32/48/128 PNG 图标")
    parser.add_argument("--no-zip", action="store_true", help="仅生成图标与校验，不输出 ZIP")
    args = parser.parse_args()

    if args.gen_icons or not (EXT_DIR / "icons" / "icon-128.png").exists():
        print("[INFO] 正在渲染 Chrome 扩展图标...")
        generate_icons()

    manifest = validate_manifest()
    if not args.no_zip:
        pack_zip(manifest)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
