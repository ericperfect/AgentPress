#!/usr/bin/env python3
"""
一键初始化新文章目录与按题材自动路由的模板骨架。

用法：
    uv run --python 3.11 python scripts/new_post.py 2026-12-demo "文章标题"
    uv run --python 3.11 python scripts/new_post.py 2026-12-demo "文章标题" --type opensource
    uv run --python 3.11 python scripts/new_post.py 2026-12-thought "随笔标题" --type essay
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import brand_config  # noqa: E402

REPO_ROOT = brand_config.REPO_ROOT


def main() -> int:
    parser = argparse.ArgumentParser(description="初始化新文章目录（支持 tech / opensource / essay 题材路由）")
    parser.add_argument("slug", help="目录名，例如 2026-12-ai-workflow")
    parser.add_argument("title", nargs="?", default="", help="文章标题")
    parser.add_argument(
        "--type",
        dest="post_type",
        choices=["tech", "opensource", "essay"],
        default="tech",
        help="题材类型：tech（三端全发）| opensource（三端+知乎问答+周刊投稿）| essay（仅公众号+小红书）",
    )
    args = parser.parse_args()

    brand = brand_config.load_brand()
    slug = args.slug.strip()
    title = args.title.strip() or slug
    post_dir = REPO_ROOT / "posts" / slug

    if post_dir.exists():
        print(f"[ERROR] 目录已存在：{post_dir}")
        return 1

    (post_dir / "assets").mkdir(parents=True, exist_ok=True)
    (post_dir / "xhs").mkdir(parents=True, exist_ok=True)

    brand_name = brand["brand_name"]
    tagline = brand["tagline"]
    github_home = brand["github_home"]
    wechat_kw = brand["wechat_default_keyword"]
    zhihu_col = brand["zhihu_column"]

    (post_dir / "source.md").write_text(
        f"""# {title}

> 唯一源稿（题材：{args.post_type}）。所有内容修改只改这里，再派生目标平台版本。

## 一句话结论

## 为什么做这件事（真实痛点）

## 核心方案与对比

| 维度 | 常见方案 | 我的方案 |
| :--- | :--- | :--- |
| 可控性与效率 | 待填 | 待填 |

## 实操细节与踩坑复盘

## 适用边界与思考
""",
        encoding="utf-8",
    )

    wechat_collection = "独立造物" if args.post_type == "opensource" else ("清醒杂谈" if args.post_type == "essay" else "AI 实战")
    (post_dir / "wechat.md").write_text(
        f"""<!-- 公众号发布提醒：
1. 封面图：assets/cover-wechat.png（2.35:1）
2. 建议合集：{wechat_collection}
3. 正文勿放可点击外链；外链统一放文末纯文本 + 引导回复关键词
-->
# {title}

（由 source.md 派生，一次性讲全不留无意义预告）

---

> 我是**{brand_name}**，{tagline}
> 本文涉及的开源仓库与工具清单，在公众号后台回复 **`{wechat_kw}`** 即可直接获取。
""",
        encoding="utf-8",
    )

    if args.post_type in {"tech", "opensource"}:
        (post_dir / "zhihu.md").write_text(
            f"""# {title}

（由 source.md 派生，保留完整可点击 GitHub 外链与工程权衡拆解）

---

> 更多 AI 技术与独立造物记录，欢迎关注知乎专栏「{zhihu_col}」及 GitHub 主页：{github_home}
""",
            encoding="utf-8",
        )

    if args.post_type == "opensource":
        (post_dir / "zhihu-qa.md").write_text(
            f"# 知乎高意图痛点问题回答草稿（{slug}）\n\n## 问答 1：\n\n（待补充）\n\n## 问答 2：\n\n（待补充）\n",
            encoding="utf-8",
        )
        (post_dir / "extra-channels.md").write_text(
            f"""# 开源项目顺手分发包（阮一峰周刊 / HelloGitHub）

## 1. 阮一峰《科技爱好者周刊》自荐（GitHub Issue 投稿）

- **投稿地址**：`https://github.com/ruanyf/weekly/issues`
- **标题建议**：`自荐开源项目：<项目名> — 一句话价值`
- **正文直接复制**：

```markdown
1. 项目名称：
2. 仓库地址：{github_home}/<Repo>
3. 开源协议：MIT
4. 项目简介：
```

## 2. HelloGitHub 自荐要点

- **投稿地址**：`https://hellogithub.com/`
- **一句话描述**：
""",
            encoding="utf-8",
        )

    xhs_short_title = title[:20]
    (post_dir / "xhs" / "copy.md").write_text(
        f"""{xhs_short_title}

（200–450 字痛点短文案，严禁出现网址和任何站外导流词）

你平时遇到过类似痛点吗？评论区聊聊 👇

#AI工具 #独立开发 #程序员 #效率工具 #技术分享
""",
        encoding="utf-8",
    )

    starter_cards = {
        "kicker": brand["kicker_default"],
        "post_type": args.post_type,
        "xhs_title": xhs_short_title,
        "wechat_summary": "一句话文章摘要（建议 ≤54 字，用于微信转发卡片预览）",
        "wechat_collection": wechat_collection,
        "zhihu_topics": ["人工智能", "效率工具", "开源项目", "AI Agent", "独立开发"] if args.post_type != "essay" else [],
        "covers": {
            "badge": "AI TECH · WORKFLOW",
            "title": f"<hl>{title}</hl>",
            "subtitle": "一句话副标题钩子（建议 18–28 字）",
            "footer_tag": brand["short_sub"],
        },
        "cards": [
            {
                "type": "cover",
                "eyebrow": "AI 技术 · 独立造物",
                "title": f"<hl>{title}</hl>",
                "subtitle": "一句话痛点副标题",
                "pills": ["关键词 1", "关键词 2", "关键词 3"],
                "metrics": [
                    {"value": "0 依赖", "label": "纯本地零门槛"},
                    {"value": "10 秒", "label": "全自动出图"},
                    {"value": "100%", "label": "数据可控"},
                ],
            },
            {
                "type": "ending",
                "title": "总结一下",
                "summary": ["核心收获 1", "核心收获 2"],
                "question": "你在实际折腾时踩过什么坑？评论区聊聊",
            },
        ],
    }
    (post_dir / "xhs" / "cards.json").write_text(
        json.dumps(starter_cards, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print(f"[OK] 已初始化文章目录（题材：{args.post_type}）：{post_dir}")
    print(f"下一步渲染验收：uv run --python 3.11 python scripts/render_post.py posts/{slug}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
