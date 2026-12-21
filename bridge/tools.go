package main

type mcpTool struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	InputSchema map[string]any `json:"inputSchema"`
}

// toolRPCMap maps MCP tool names strictly to draft-only / fill-only Chrome Extension RPC methods.
var toolRPCMap = map[string]string{
	"press_status":             "press.status",
	"press_list_options":       "press.list_options",
	"press_check_compliance":   "press.check_compliance",
	"press_open_studio":        "press.open_studio",
	"press_get_studio_draft":   "press.get_studio_draft",
	"press_sync_studio_draft":  "press.sync_studio_draft",
	"wechat_save_draft":        "wechat.save_draft",
	"wechat_set_keyword_reply": "wechat.set_keyword_reply",
	"wechat_open_editor":       "wechat.open_editor",
	"zhihu_save_draft":         "zhihu.save_draft",
	"xhs_fill_note":            "xhs.fill_note",
}

func listMCPTools() []mcpTool {
	return []mcpTool{
		{
			Name:        "press_read_skill",
			Description: "按需读取内置在 MCP 桥里的 AgentPress 完整创作规范与协议文档（零额外 Skill 安装即可开箱使用，纯本地秒回）。首次起草或不确定卡片 JSON / 平台红线时调用。",
			InputSchema: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"topic": map[string]any{
						"type":        "string",
						"enum":        []string{"workflow", "platforms", "cards", "all"},
						"default":     "workflow",
						"description": "要读取的规范模块：workflow（5步标准协作 SOP）| platforms（公众号/知乎/小红书差异化与红线规则）| cards（press_open_studio 协议、6种3:4卡片版式与4种自由透传）| all（完整合集）",
					},
				},
			},
		},
		{
			Name:        "press_status",
			Description: "检查 AgentPress Chrome 扩展连接状态、已注册目标平台清单及各平台实时登录态（仅草稿模式；当前内置微信公众号、知乎、小红书，可扩展更多平台）。",
			InputSchema: map[string]any{"type": "object", "properties": map[string]any{}},
		},
		{
			Name:        "press_list_options",
			Description: "实时读取已登录各平台后台的真实选项列表（如公众号合集、知乎专栏、小红书关联活动等）。",
			InputSchema: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"platform": map[string]any{
						"type":        "string",
						"default":     "all",
						"description": "目标平台 ID（all 表示全部已注册平台；当前内置 weixin / zhihu / xiaohongshu，后续扩展平台同理）",
					},
				},
			},
		},
		{
			Name:        "press_check_compliance",
			Description: "执行多平台合规红线与本地私有隐私词表质检（拦截小红书禁词/网址/超20字标题、公众号外链与隐私敏感词，支持通过 target_platforms 指定本次目标平台与 platforms 扩展字段）。",
			InputSchema: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"target_platforms": map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
					"cover":            map[string]any{"type": "object", "description": "可选：封面文案对象（badge / title / subtitle / footer_tag）"},
					"wechat_title":     map[string]any{"type": "string"},
					"wechat_digest":    map[string]any{"type": "string"},
					"wechat_md":        map[string]any{"type": "string"},
					"wechat_html":      map[string]any{"type": "string", "description": "可选：自定义微信公众号 HTML（会检查隐私词与非法外链）"},
					"zhihu_title":      map[string]any{"type": "string"},
					"zhihu_md":         map[string]any{"type": "string"},
					"xhs_title":        map[string]any{"type": "string"},
					"xhs_body":         map[string]any{"type": "string"},
					"xhs_tags":         map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
					"cards":            map[string]any{"type": "array", "items": map[string]any{"type": "object"}},
					"extra_blocklist":  map[string]any{"type": "array", "items": map[string]any{"type": "string"}, "description": "可选：本次额外追加的私有隐私屏蔽词"},
					"platforms":        map[string]any{"type": "object", "description": "可扩展的自定义平台稿件映射（为后续新增平台预留）"},
				},
			},
		},
		{
			Name:        "press_open_studio",
			Description: "将 AI 按「一源多端」适配好的多平台稿件与卡片推入 Chrome 扩展内置「1:1 多平台创作预览台 (studio.html)」。支持内置 3 套风格，也支持透传 customTheme 自定义配色、wechat.content_html 自定义 HTML、自定义封面/小红书图（cover.wechat_image_path / cover.zhihu_image_path / xhs.image_paths）以及正文插图映射（asset_paths）。",
			InputSchema: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"sourceMarkdown":  map[string]any{"type": "string", "description": "可选：原始唯一源稿 Markdown"},
					"targetPlatforms": map[string]any{"type": "array", "items": map[string]any{"type": "string"}, "description": "本次目标平台 ID 列表（如 [\"weixin\",\"zhihu\",\"xiaohongshu\"]）"},
					"themeId":         map[string]any{"type": "string", "description": "视觉风格 ID：内置 cyber-dark / apple-light / warm-editorial，或传 custom 搭配 customTheme"},
					"customTheme":     map[string]any{"type": "object", "description": "可选：自定义配色主题（支持 name / isDark / bg / surface / accent / accent2 / text 或细粒度 canvas / wechat 字段）"},
					"cover":           map[string]any{"type": "object", "description": "封面配置；支持传 wechat_image_path / zhihu_image_path 本地路径或 wechatImage / zhihuImage DataURL 直通原图"},
					"wechat":          map[string]any{"type": "object", "description": "公众号稿件；传 content_html 时直接按自定义 HTML 1:1 渲染并直通草稿箱"},
					"zhihu":           map[string]any{"type": "object"},
					"xhs":             map[string]any{"type": "object", "description": "小红书稿件；传 image_paths 本地路径数组或 customImages 时直接按原图 1:1 展示并用于填表"},
					"asset_paths":     map[string]any{"type": "object", "description": "可选：正文插图本地路径映射（如 {\"assets/arch.png\": \"/abs/path/arch.png\"}）；桥接会自动编码供 Studio 1:1 预览并在推草稿时自动上传替换"},
					"assets":          map[string]any{"type": "object", "description": "可选：已编码的正文插图映射（placeholder -> {name, mimeType, base64} 或 DataURL）"},
					"brand":           map[string]any{"type": "object", "description": "可选：同步更新本机 Studio 品牌配置（brand_name / kicker_default / tagline / short_sub，未传 avatar_data_uri 时保留已有头像）"},
					"focus":           map[string]any{"type": "boolean", "description": "可选：是否将浏览器切至 Studio 前台标签页（默认 false，后台静默更新不抢焦点）"},
					"platforms":       map[string]any{"type": "object", "description": "可扩展平台扩展映射（为未来接入掘金/CSDN/X 等平台预留）"},
				},
			},
		},
		{
			Name:        "press_get_studio_draft",
			Description: "读取用户在 AgentPress Studio 预览台中微调后的最新终稿 JSON，便于同步回本地文档。",
			InputSchema: map[string]any{"type": "object", "properties": map[string]any{}},
		},
		{
			Name:        "press_sync_studio_draft",
			Description: "【仅在获得作者明确确认后调用】直接驱动本机 Chrome Studio 将当前终稿的内置 Canvas 封面与 3:4 卡片（或自定义原图）编码为 PNG，并一键安全填入所选平台草稿箱。彻底解决纯 MCP 模式下本地磁盘无渲染图的问题；物理只存草稿，绝不自动公开发布。",
			InputSchema: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"platforms": map[string]any{
						"type":        "array",
						"items":       map[string]any{"type": "string"},
						"description": "可选：指定要填入草稿箱的平台 ID 列表（如 [\"weixin\",\"zhihu\",\"xiaohongshu\"]）；省略时按 Studio 当前勾选的目标平台执行",
					},
				},
			},
		},
		{
			Name:        "wechat_save_draft",
			Description: "将 Markdown/HTML 编译为真内联品牌样式并存入微信公众号草稿箱（含封面、摘要、原创声明、赞赏、合集、留言权限、创作来源、平台推荐）。若使用 Studio 内置 Canvas 封面，优先调用 press_sync_studio_draft。物理不触发发表。",
			InputSchema: map[string]any{
				"type":     "object",
				"required": []string{"title"},
				"properties": map[string]any{
					"app_msg_id":         map[string]any{"type": "string", "description": "可选：已有公众号草稿 ID，传入时覆盖更新该草稿"},
					"title":              map[string]any{"type": "string"},
					"markdown":          map[string]any{"type": "string"},
					"content_html":      map[string]any{"type": "string"},
					"theme_id":          map[string]any{"type": "string", "default": "cyber-dark"},
					"custom_theme":      map[string]any{"type": "object", "description": "可选：当 theme_id=custom 时的自定义配色对象"},
					"author":            map[string]any{"type": "string"},
					"digest":            map[string]any{"type": "string"},
					"cover_path":        map[string]any{"type": "string", "description": "本地 2.35:1 封面 PNG 绝对路径（由本地桥自动编码）"},
					"collection":        map[string]any{"type": "string"},
					"original":           map[string]any{"type": "boolean", "default": true},
					"can_reward":         map[string]any{"type": "boolean", "default": false, "description": "是否开启赞赏（需先声明原创）"},
					"platform_recommend": map[string]any{"type": "boolean", "default": true, "description": "是否开启平台推荐"},
					"open_comment":       map[string]any{"type": "boolean", "default": true},
					"only_fans_comment":  map[string]any{"type": "boolean", "default": false},
					"claim_source_type":  map[string]any{"type": "string", "description": "创作来源：空=不添加，4=包含AI辅助创作，1=取材网络，2=个人观点仅供参考"},
					"source_url":         map[string]any{"type": "string"},
				},
			},
		},
		{
			Name:        "wechat_set_keyword_reply",
			Description: "在微信公众号后台配置关键词自动回复（默认半匹配，用于个人未认证号替代正文外链）。",
			InputSchema: map[string]any{
				"type":     "object",
				"required": []string{"keyword", "reply_text"},
				"properties": map[string]any{
					"keyword":     map[string]any{"type": "string"},
					"reply_text":  map[string]any{"type": "string"},
					"rule_name":   map[string]any{"type": "string"},
					"exact_match": map[string]any{"type": "boolean", "default": false},
				},
			},
		},
		{
			Name:        "wechat_open_editor",
			Description: "在 Chrome 打开指定公众号草稿编辑页，便于作者手机 2 秒扫码发表。",
			InputSchema: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"app_msg_id": map[string]any{"type": "string"},
				},
			},
		},
		{
			Name:        "zhihu_save_draft",
			Description: "将文章同步至知乎专栏草稿箱（自动通过 OSS 上传 16:9 封面、自动检索绑定最多 3 个话题、写入专栏/创作声明/评论权限/定时发布）。若使用 Studio 内置 Canvas 封面，优先调用 press_sync_studio_draft。仅存草稿，绝不自动发布。",
			InputSchema: map[string]any{
				"type":     "object",
				"required": []string{"title"},
				"properties": map[string]any{
					"title":              map[string]any{"type": "string"},
					"markdown":           map[string]any{"type": "string"},
					"content_html":       map[string]any{"type": "string"},
					"cover_path":         map[string]any{"type": "string", "description": "本地 16:9 封面 PNG 绝对路径"},
					"topics":             map[string]any{"type": "array", "items": map[string]any{"type": "string"}, "description": "知乎文章话题（知乎接口硬上限最多 3 个）"},
					"column":             map[string]any{"type": "string"},
					"disclaimer_type":    map[string]any{"type": "string", "description": "创作声明：空=无，ai_creation=包含AI辅助创作，personal_experience=个人观点仅供参考，fictional=包含虚构创作"},
					"comment_permission": map[string]any{"type": "string", "enum": []string{"anyone", "censor", "nobody"}, "default": "anyone"},
					"question_url":       map[string]any{"type": "string", "description": "可选：投稿至知乎问题 URL 或问题 ID"},
					"schedule_time":      map[string]any{"type": "string", "description": "可选：定时发布时间（ISO 格式）"},
				},
			},
		},
		{
			Name:        "xhs_fill_note",
			Description: "打开小红书原生多图图文页 (target=image)，自动上传本地 PNG 卡片、填 ≤20 字标题与正文、点选真实蓝字 #话题并配置内容设置，填完自动滚动到底部提交区供人工核对后 1 键点击「暂存离开」或「发布」（尊重页面 closed Shadow DOM 隔离，物理无自动发布）。若使用 Studio 内置 Canvas 卡片（磁盘无 PNG），请改用 press_sync_studio_draft。",
			InputSchema: map[string]any{
				"type":     "object",
				"required": []string{"title", "content", "image_paths"},
				"properties": map[string]any{
					"title":               map[string]any{"type": "string", "description": "严格 ≤20 字"},
					"content":             map[string]any{"type": "string"},
					"image_paths":         map[string]any{"type": "array", "items": map[string]any{"type": "string"}, "description": "本地 3:4 PNG/JPG 图片绝对路径数组（至少 1 张）"},
					"tags":                map[string]any{"type": "array", "items": map[string]any{"type": "string"}},
					"collection":          map[string]any{"type": "string"},
					"original":            map[string]any{"type": "boolean"},
					"content_declaration": map[string]any{"type": "string", "description": "内容类型声明（如 笔记含AI合成内容 / 虚构演绎，仅供娱乐 / 内容包含营销广告 / 内容来源声明）"},
					"location":            map[string]any{"type": "string"},
					"activity":            map[string]any{"type": "string"},
					"allow_copy":          map[string]any{"type": "boolean"},
					"schedule_time":       map[string]any{"type": "string", "description": "可选：定时发布时间（YYYY-MM-DD HH:mm）"},
					"mode":                map[string]any{"type": "string", "enum": []string{"fill_only"}, "default": "fill_only", "description": "仅智能填表留页，滚至底部由人工确认点击「暂存离开」或「发布」"},
				},
			},
		},
	}
}
