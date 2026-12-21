package main

import (
	"embed"
	"fmt"
	"strings"
)

//go:embed skills/*.md
var embeddedSkillsFS embed.FS

// mcpInstructions is returned during MCP `initialize` so any MCP client knows the
// standard AgentPress 5-step draft-only workflow even without installing external skill files.
const mcpInstructions = `AgentPress is a 100% local, physically draft-only multi-platform publishing engine (WeChat Official Account, Zhihu Column, Xiaohongshu image notes, and extensible platforms).

Standard 5-step workflow (follow strictly):
1. Inspect environment: call press_status and press_list_options(platform="all") to read real logged-in status and existing collections/columns/activities (never invent option names).
2. Read rules on demand: call press_read_skill(topic="platforms") for platform red lines and press_read_skill(topic="cards") for the 6 built-in 3:4 card schemas (cover/showcase/compare/bullets/code/ending) and asset_paths passthrough before drafting.
3. Mandatory compliance gate: call press_check_compliance with cover, wechat_*, zhihu_*, xhs_*, and cards; require passed=true and errorCount=0 before proceeding.
4. Preview first (do NOT write to external platforms yet): call press_open_studio with the adapted bundle (and asset_paths for local body/showcase images), then STOP and ask the user for explicit confirmation.
5. Draft-only sync after explicit user approval: call press_sync_studio_draft(platforms=[...]) (or direct *_save_draft / xhs_fill_note when local PNG paths already exist). Never bypass user confirmation; final public publishing is always manual.`

func readEmbeddedSkill(topic string) (string, error) {
	norm := strings.ToLower(strings.TrimSpace(topic))
	readDoc := func(name string) (string, error) {
		raw, err := embeddedSkillsFS.ReadFile("skills/" + name)
		if err != nil {
			return "", fmt.Errorf("读取内置技能文档失败 (%s): %w", name, err)
		}
		return strings.TrimSpace(string(raw)), nil
	}

	switch norm {
	case "", "workflow", "sop", "guide", "overview":
		return readDoc("workflow.md")
	case "platforms", "platform", "rules", "compliance":
		return readDoc("platforms.md")
	case "cards", "card", "schema", "cards-schema", "json":
		return readDoc("cards.md")
	case "all", "full":
		w, err := readDoc("workflow.md")
		if err != nil {
			return "", err
		}
		p, err := readDoc("platforms.md")
		if err != nil {
			return "", err
		}
		c, err := readDoc("cards.md")
		if err != nil {
			return "", err
		}
		return strings.Join([]string{w, p, c}, "\n\n---\n\n"), nil
	default:
		return "", fmt.Errorf("未知技能主题 %q，可选值：workflow（5步流程）| platforms（三平台红线规范）| cards（6种卡片与JSON协议）| all（全部）", topic)
	}
}
