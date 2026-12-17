#!/usr/bin/env python3
"""加载 templates/brand/brand.json 品牌配置，供所有脚本统一复用。"""

from __future__ import annotations

import base64
import json
import mimetypes
from pathlib import Path
from typing import Any, Dict

REPO_ROOT = Path(__file__).resolve().parent.parent
BRAND_JSON_PATH = REPO_ROOT / "templates" / "brand" / "brand.json"

DEFAULT_BRAND: Dict[str, Any] = {
    "brand_name": "YourBrand",
    "author": "Author",
    "tagline": "独立技术记录与思考。",
    "short_sub": "AI 技术与独立造物",
    "kicker_default": "CONTENT STUDIO · AI TECH",
    "avatar": "templates/brand/avatar.jpg",
    "github_home": "https://github.com/yourname",
    "wechat_default_keyword": "GitHub",
    "zhihu_column": "技术笔记",
}


def load_brand() -> Dict[str, Any]:
    brand = dict(DEFAULT_BRAND)
    if BRAND_JSON_PATH.exists():
        data = json.loads(BRAND_JSON_PATH.read_text(encoding="utf-8-sig"))
        if isinstance(data, dict):
            brand.update(data)
    return brand


def load_avatar_data_uri(brand: Dict[str, Any] | None = None) -> str:
    cfg = brand or load_brand()
    rel = cfg.get("avatar", "templates/brand/avatar.jpg")
    avatar_path = Path(rel)
    if not avatar_path.is_absolute():
        avatar_path = REPO_ROOT / rel
    if not avatar_path.exists():
        return ""
    mime, _ = mimetypes.guess_type(str(avatar_path))
    mime = mime or "image/jpeg"
    b64 = base64.b64encode(avatar_path.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{b64}"
