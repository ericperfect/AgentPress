// AgentPress Local Streamable-HTTP MCP <-> Chrome Extension Bridge (GPL-3.0)
//
// Zero Python, zero Node.js — compiles into a ~7MB standalone binary.
// Strictly binds 127.0.0.1, enforces Bearer Token on /mcp, enforces chrome-extension:// Origin
// and Token on /ws, and physically exposes ONLY draft-only / fill-only tools.
package main

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"mime"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

const (
	bridgeVersion = "0.2.3"
	defaultPort   = 9533
)

type localConfig struct {
	Token  string `json:"token"`
	WSPort int    `json:"ws_port"`
}

func configPath() string {
	if dir := os.Getenv("AGENTPRESS_CONFIG_DIR"); dir != "" {
		return filepath.Join(dir, "config.json")
	}
	home, _ := os.UserHomeDir()
	return filepath.Join(home, ".agentpress", "config.json")
}

func generateToken() string {
	b := make([]byte, 18)
	_, _ = rand.Read(b)
	return "ap_" + hex.EncodeToString(b)
}

func saveConfigFile(cfg localConfig) error {
	p := configPath()
	if err := os.MkdirAll(filepath.Dir(p), 0o700); err != nil {
		return err
	}
	out, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(p, append(out, '\n'), 0o600)
}

func loadOrCreateConfig(flagToken string, flagPort int, regenerate bool) localConfig {
	cfg := localConfig{WSPort: defaultPort}
	p := configPath()
	if raw, err := os.ReadFile(p); err == nil {
		_ = json.Unmarshal(raw, &cfg)
	}
	if cfg.WSPort == 0 {
		cfg.WSPort = defaultPort
	}
	if envPort := os.Getenv("AGENTPRESS_WS_PORT"); envPort != "" {
		var ep int
		if _, err := fmt.Sscanf(envPort, "%d", &ep); err == nil && ep > 0 {
			cfg.WSPort = ep
		}
	}
	shouldSave := false
	if flagPort > 0 {
		if flagPort < 1024 || flagPort > 65535 {
			log.Fatalf("无效端口 %d：请使用 1024–65535 范围内的端口", flagPort)
		}
		cfg.WSPort = flagPort
		shouldSave = true
	}
	if envTok := strings.TrimSpace(os.Getenv("AGENTPRESS_TOKEN")); envTok != "" && !regenerate {
		cfg.Token = envTok
	}
	if flagToken != "" {
		cfg.Token = flagToken
		shouldSave = true
	}
	if cfg.Token == "" || regenerate {
		cfg.Token = generateToken()
		shouldSave = true
	}
	if shouldSave {
		_ = saveConfigFile(cfg)
	}
	return cfg
}

type rpcResult struct {
	OK     bool           `json:"ok"`
	Result any            `json:"result,omitempty"`
	Error  map[string]any `json:"error,omitempty"`
}

type BridgeServer struct {
	token      string
	mu         sync.Mutex
	conn       *websocket.Conn
	extVersion string
	pending    map[string]chan rpcResult
	upgrader   websocket.Upgrader
	onShutdown func()
}

func NewBridgeServer(token string) *BridgeServer {
	s := &BridgeServer{
		token:   token,
		pending: make(map[string]chan rpcResult),
	}
	s.upgrader = websocket.Upgrader{
		ReadBufferSize:  64 * 1024,
		WriteBufferSize: 64 * 1024,
		CheckOrigin: func(r *http.Request) bool {
			origin := r.Header.Get("Origin")
			if origin == "" {
				return true
			}
			return strings.HasPrefix(origin, "chrome-extension://") || strings.HasPrefix(origin, "extension://")
		},
	}
	return s
}

func tokenMatch(provided, expected string) bool {
	if provided == "" || expected == "" {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(provided), []byte(expected)) == 1
}

func (s *BridgeServer) handleWS(w http.ResponseWriter, r *http.Request) {
	origin := r.Header.Get("Origin")
	if origin != "" && !strings.HasPrefix(origin, "chrome-extension://") && !strings.HasPrefix(origin, "extension://") {
		http.Error(w, "forbidden origin", http.StatusForbidden)
		return
	}
	provided := r.URL.Query().Get("token")
	if !tokenMatch(provided, s.token) {
		http.Error(w, "invalid token", http.StatusUnauthorized)
		return
	}

	conn, err := s.upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	conn.SetReadLimit(32 * 1024 * 1024)

	s.mu.Lock()
	if s.conn != nil {
		_ = s.conn.Close()
	}
	s.conn = conn
	s.extVersion = r.URL.Query().Get("ext_version")
	s.mu.Unlock()

	log.Printf("[WS] AgentPress Chrome 扩展已连接 (v%s)", s.extVersion)

	defer func() {
		s.mu.Lock()
		if s.conn == conn {
			s.conn = nil
			for id, ch := range s.pending {
				ch <- rpcResult{OK: false, Error: map[string]any{"code": "EXTENSION_DISCONNECTED", "message": "Chrome 扩展连接已断开"}}
				delete(s.pending, id)
			}
		}
		s.mu.Unlock()
		_ = conn.Close()
		log.Printf("[WS] Chrome 扩展已断开")
	}()

	for {
		_, data, err := conn.ReadMessage()
		if err != nil {
			return
		}
		var msg map[string]any
		if json.Unmarshal(data, &msg) != nil {
			continue
		}
		switch msg["type"] {
		case "ping":
			s.writeWS(conn, map[string]any{"type": "pong", "ts": msg["ts"]})
		case "hello":
			if v, ok := msg["extensionVersion"].(string); ok && v != "" {
				s.mu.Lock()
				s.extVersion = v
				s.mu.Unlock()
			}
		case "rpc_response":
			id, _ := msg["id"].(string)
			okFlag, _ := msg["ok"].(bool)
			errMap, _ := msg["error"].(map[string]any)
			s.mu.Lock()
			ch, exists := s.pending[id]
			delete(s.pending, id)
			s.mu.Unlock()
			if exists {
				ch <- rpcResult{OK: okFlag, Result: msg["result"], Error: errMap}
			}
		}
	}
}

func (s *BridgeServer) writeWS(conn *websocket.Conn, payload any) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.conn != conn {
		return fmt.Errorf("stale connection")
	}
	return conn.WriteJSON(payload)
}

func (s *BridgeServer) callExtension(method string, params map[string]any, timeout time.Duration) (any, error) {
	s.mu.Lock()
	conn := s.conn
	if conn == nil {
		s.mu.Unlock()
		return nil, fmt.Errorf("AgentPress Chrome 扩展未连接，请确认 Chrome 已打开并启用扩展中的「本地 MCP 桥接」开关")
	}
	idBytes := make([]byte, 8)
	_, _ = rand.Read(idBytes)
	reqID := hex.EncodeToString(idBytes)
	ch := make(chan rpcResult, 1)
	s.pending[reqID] = ch
	err := conn.WriteJSON(map[string]any{
		"type":   "rpc_request",
		"id":     reqID,
		"method": method,
		"params": params,
	})
	s.mu.Unlock()
	if err != nil {
		s.mu.Lock()
		delete(s.pending, reqID)
		s.mu.Unlock()
		return nil, err
	}

	select {
	case res := <-ch:
		if !res.OK {
			msg, _ := res.Error["message"].(string)
			if msg == "" {
				msg = "扩展执行失败"
			}
			return nil, fmt.Errorf("%s", msg)
		}
		return res.Result, nil
	case <-time.After(timeout):
		s.mu.Lock()
		delete(s.pending, reqID)
		s.mu.Unlock()
		return nil, fmt.Errorf("调用 %s 超时 (%v)", method, timeout)
	}
}

func encodeLocalFile(path string) (map[string]any, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("读取本地图片失败 (%s): %w", path, err)
	}
	mt := mime.TypeByExtension(filepath.Ext(path))
	if mt == "" {
		mt = "image/png"
	}
	b64 := base64.StdEncoding.EncodeToString(raw)
	return map[string]any{
		"name":     filepath.Base(path),
		"mimeType": mt,
		"base64":   b64,
	}, nil
}

// hydrateStudioDraftMap hydrates local file path params inside a Studio draft object:
// - `cover.wechat_image_path` -> `cover.wechatImage`
// - `cover.zhihu_image_path` -> `cover.zhihuImage`
// - `xhs.image_paths` -> `xhs.customImages`
// - `asset_paths` (`{"assets/arch.png": "/abs/path/arch.png"}`) -> `assets`
func hydrateStudioDraftMap(m map[string]any) (map[string]any, error) {
	out := make(map[string]any, len(m))
	for k, v := range m {
		out[k] = v
	}

	// Nested custom cover image hydration for press_open_studio
	if coverMap, ok := out["cover"].(map[string]any); ok {
		nextCover := make(map[string]any, len(coverMap))
		for k, v := range coverMap {
			nextCover[k] = v
		}
		if p, ok := nextCover["wechat_image_path"].(string); ok && strings.TrimSpace(p) != "" {
			obj, err := encodeLocalFile(p)
			if err != nil {
				return nil, err
			}
			nextCover["wechatImage"] = obj
			delete(nextCover, "wechat_image_path")
		}
		if p, ok := nextCover["zhihu_image_path"].(string); ok && strings.TrimSpace(p) != "" {
			obj, err := encodeLocalFile(p)
			if err != nil {
				return nil, err
			}
			nextCover["zhihuImage"] = obj
			delete(nextCover, "zhihu_image_path")
		}
		out["cover"] = nextCover
	}

	// Nested custom Xiaohongshu image hydration for press_open_studio
	if xhsMap, ok := out["xhs"].(map[string]any); ok {
		if ips, ok := xhsMap["image_paths"].([]any); ok && len(ips) > 0 {
			nextXhs := make(map[string]any, len(xhsMap))
			for k, v := range xhsMap {
				nextXhs[k] = v
			}
			encoded := make([]map[string]any, 0, len(ips))
			for _, item := range ips {
				p, _ := item.(string)
				if strings.TrimSpace(p) == "" {
					continue
				}
				obj, err := encodeLocalFile(p)
				if err != nil {
					return nil, err
				}
				encoded = append(encoded, obj)
			}
			nextXhs["customImages"] = encoded
			delete(nextXhs, "image_paths")
			out["xhs"] = nextXhs
		}
	}

	// Inline article body image hydration: asset_paths map[placeholder]absPath -> assets map[placeholder]{name,mimeType,base64}
	if apMap, ok := out["asset_paths"].(map[string]any); ok && len(apMap) > 0 {
		assets := make(map[string]any, len(apMap))
		if existing, ok := out["assets"].(map[string]any); ok {
			for k, v := range existing {
				assets[k] = v
			}
		}
		for placeholder, rawPath := range apMap {
			key := strings.TrimSpace(placeholder)
			p, _ := rawPath.(string)
			p = strings.TrimSpace(p)
			if key == "" || p == "" {
				continue
			}
			obj, err := encodeLocalFile(p)
			if err != nil {
				return nil, err
			}
			assets[key] = obj
		}
		out["assets"] = assets
		delete(out, "asset_paths")
	}

	return out, nil
}

// hydrateLocalImages converts optional local file path params into base64 image objects
// before forwarding over loopback WebSocket:
// - Top-level: `cover_path`, `image_paths`, `images[].path` (for platform draft tools)
// - Studio draft (top-level or nested under `draft`): `cover.*_image_path`, `xhs.image_paths`, `asset_paths`
func hydrateLocalImages(args map[string]any) (map[string]any, error) {
	out := make(map[string]any, len(args))
	for k, v := range args {
		out[k] = v
	}
	if cp, ok := out["cover_path"].(string); ok && strings.TrimSpace(cp) != "" {
		obj, err := encodeLocalFile(cp)
		if err != nil {
			return nil, err
		}
		out["cover"] = obj
		delete(out, "cover_path")
	}
	if ips, ok := out["image_paths"].([]any); ok && len(ips) > 0 {
		encoded := make([]map[string]any, 0, len(ips))
		for _, item := range ips {
			p, _ := item.(string)
			if strings.TrimSpace(p) == "" {
				continue
			}
			obj, err := encodeLocalFile(p)
			if err != nil {
				return nil, err
			}
			encoded = append(encoded, obj)
		}
		out["images"] = encoded
		delete(out, "image_paths")
	}
	if imgs, ok := out["images"].([]any); ok && len(imgs) > 0 {
		hydratedImgs := make([]any, 0, len(imgs))
		changed := false
		for _, item := range imgs {
			im, ok := item.(map[string]any)
			if !ok {
				hydratedImgs = append(hydratedImgs, item)
				continue
			}
			p, _ := im["path"].(string)
			if strings.TrimSpace(p) != "" && im["base64"] == nil {
				obj, err := encodeLocalFile(strings.TrimSpace(p))
				if err != nil {
					return nil, err
				}
				nextIm := make(map[string]any, len(im)+3)
				for k, v := range im {
					if k == "path" {
						continue
					}
					nextIm[k] = v
				}
				for k, v := range obj {
					if _, exists := nextIm[k]; !exists {
						nextIm[k] = v
					}
				}
				hydratedImgs = append(hydratedImgs, nextIm)
				changed = true
			} else {
				hydratedImgs = append(hydratedImgs, item)
			}
		}
		if changed {
			out["images"] = hydratedImgs
		}
	}

	var err error
	out, err = hydrateStudioDraftMap(out)
	if err != nil {
		return nil, err
	}

	// Support wrapped `{ draft: { ... }, asset_paths?: { ... } }` calls to press_open_studio
	if draftMap, ok := out["draft"].(map[string]any); ok {
		hydratedDraft, err := hydrateStudioDraftMap(draftMap)
		if err != nil {
			return nil, err
		}
		if topAssets, ok := out["assets"].(map[string]any); ok && len(topAssets) > 0 {
			mergedAssets := make(map[string]any, len(topAssets))
			if existing, ok := hydratedDraft["assets"].(map[string]any); ok {
				for k, v := range existing {
					mergedAssets[k] = v
				}
			}
			for k, v := range topAssets {
				mergedAssets[k] = v
			}
			hydratedDraft["assets"] = mergedAssets
			delete(out, "assets")
		}
		out["draft"] = hydratedDraft
	}

	return out, nil
}

func (s *BridgeServer) handleHealth(w http.ResponseWriter, _ *http.Request) {
	s.mu.Lock()
	connected := s.conn != nil
	ver := s.extVersion
	s.mu.Unlock()
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"ok":                 true,
		"bridgeVersion":      bridgeVersion,
		"extensionConnected": connected,
		"extensionVersion":   ver,
		"mode":               "draft_only",
	})
}

func (s *BridgeServer) handleMCP(w http.ResponseWriter, r *http.Request) {
	auth := strings.TrimSpace(r.Header.Get("Authorization"))
	bearer := strings.TrimPrefix(auth, "Bearer ")
	if !strings.HasPrefix(auth, "Bearer ") || !tokenMatch(strings.TrimSpace(bearer), s.token) {
		http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
		return
	}

	var req struct {
		JSONRPC string         `json:"jsonrpc"`
		ID      any            `json:"id"`
		Method  string         `json:"method"`
		Params  map[string]any `json:"params"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid json"}`, http.StatusBadRequest)
		return
	}

	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	writeJSONRPC := func(result any, rpcErr map[string]any) {
		resp := map[string]any{"jsonrpc": "2.0", "id": req.ID}
		if rpcErr != nil {
			resp["error"] = rpcErr
		} else {
			resp["result"] = result
		}
		_ = json.NewEncoder(w).Encode(resp)
	}

	switch req.Method {
	case "initialize":
		w.Header().Set("Mcp-Session-Id", "agentpress-local")
		writeJSONRPC(map[string]any{
			"protocolVersion": "2025-03-26",
			"capabilities":    map[string]any{"tools": map[string]any{}},
			"serverInfo":      map[string]any{"name": "agentpress-bridge", "version": bridgeVersion},
			"instructions":    mcpInstructions,
		}, nil)
	case "notifications/initialized":
		w.WriteHeader(http.StatusAccepted)
	case "ping":
		writeJSONRPC(map[string]any{}, nil)
	case "tools/list":
		writeJSONRPC(map[string]any{"tools": listMCPTools()}, nil)
	case "tools/call":
		toolName, _ := req.Params["name"].(string)
		rawArgs, _ := req.Params["arguments"].(map[string]any)
		if rawArgs == nil {
			rawArgs = map[string]any{}
		}
		if toolName == "press_read_skill" {
			topic, _ := rawArgs["topic"].(string)
			doc, err := readEmbeddedSkill(topic)
			if err != nil {
				writeJSONRPC(map[string]any{
					"isError": true,
					"content": []map[string]any{{"type": "text", "text": err.Error()}},
				}, nil)
				return
			}
			writeJSONRPC(map[string]any{
				"content": []map[string]any{{"type": "text", "text": doc}},
			}, nil)
			return
		}
		rpcMethod, allowed := toolRPCMap[toolName]
		if !allowed {
			writeJSONRPC(nil, map[string]any{"code": -32601, "message": "Unknown tool: " + toolName})
			return
		}
		if toolName == "xhs_fill_note" {
			if t, _ := rawArgs["title"].(string); len([]rune(strings.TrimSpace(t))) > 20 {
				writeJSONRPC(map[string]any{
					"isError": true,
					"content": []map[string]any{{"type": "text", "text": "小红书标题超过 20 字硬上限，请缩短后重试"}},
				}, nil)
				return
			}
			ips, _ := rawArgs["image_paths"].([]any)
			imgs, _ := rawArgs["images"].([]any)
			if len(ips) == 0 && len(imgs) == 0 {
				writeJSONRPC(map[string]any{
					"isError": true,
					"content": []map[string]any{{"type": "text", "text": "xhs_fill_note 至少需要 1 张本地图片路径（image_paths）；若使用 Studio 内置 Canvas 卡片，请改调 press_sync_studio_draft"}},
				}, nil)
				return
			}
		}
		hydrated, err := hydrateLocalImages(rawArgs)
		if err != nil {
			writeJSONRPC(map[string]any{
				"isError": true,
				"content": []map[string]any{{"type": "text", "text": err.Error()}},
			}, nil)
			return
		}
		res, err := s.callExtension(rpcMethod, hydrated, 120*time.Second)
		if err != nil {
			writeJSONRPC(map[string]any{
				"isError": true,
				"content": []map[string]any{{"type": "text", "text": err.Error()}},
			}, nil)
			return
		}
		pretty, _ := json.MarshalIndent(res, "", "  ")
		writeJSONRPC(map[string]any{
			"content": []map[string]any{{"type": "text", "text": string(pretty)}},
		}, nil)
	default:
		writeJSONRPC(nil, map[string]any{"code": -32601, "message": "Method not found: " + req.Method})
	}
}

func (s *BridgeServer) handleShutdown(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	auth := strings.TrimSpace(r.Header.Get("Authorization"))
	if !strings.HasPrefix(auth, "Bearer ") || !tokenMatch(strings.TrimPrefix(auth, "Bearer "), s.token) {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"ok": true, "stopping": true})
	if s.onShutdown != nil {
		s.onShutdown()
		return
	}
	go func() {
		time.Sleep(150 * time.Millisecond)
		os.Exit(0)
	}()
}

func (s *BridgeServer) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/ws", s.handleWS)
	mux.HandleFunc("/mcp", s.handleMCP)
	mux.HandleFunc("/health", s.handleHealth)
	mux.HandleFunc("/shutdown", s.handleShutdown)
	return mux
}

func printConfigSnippet(cfg localConfig) {
	fmt.Printf("AgentPress Local Bridge v%s (GPL-3.0 · 仅草稿模式)\n", bridgeVersion)
	fmt.Printf("  MCP 端点 (Streamable HTTP) : http://127.0.0.1:%d/mcp\n", cfg.WSPort)
	fmt.Printf("  Chrome 扩展 WebSocket 端点 : ws://127.0.0.1:%d/ws\n", cfg.WSPort)
	fmt.Printf("  配对 Token                 : %s\n", cfg.Token)
	fmt.Printf("  本地配置文件               : %s\n\n", configPath())
	snippet, _ := json.MarshalIndent(map[string]any{
		"mcpServers": map[string]any{
			"agentpress": map[string]any{
				"url": fmt.Sprintf("http://127.0.0.1:%d/mcp", cfg.WSPort),
				"headers": map[string]string{
					"Authorization": "Bearer " + cfg.Token,
				},
			},
		},
	}, "", "  ")
	fmt.Println("粘贴到任意本地 Harness / Antigravity / Cursor / Claude 客户端：")
	fmt.Println(string(snippet))
}

func main() {
	cmd := "serve"
	args := os.Args[1:]
	if len(args) > 0 && !strings.HasPrefix(args[0], "-") {
		cmd = args[0]
		args = args[1:]
	}

	fs := flag.NewFlagSet(cmd, flag.ExitOnError)
	flagPort := fs.Int("port", 0, "本机监听端口（仅绑定 127.0.0.1，默认 9533）")
	flagToken := fs.String("token", "", "自定义配对 Token")
	flagRegen := fs.Bool("regenerate", false, "重新生成随机 Token")
	flagLogFile := fs.String("log-file", "", "可选日志输出文件路径（后台静默运行时使用）")
	_ = fs.Parse(args)

	cfg := loadOrCreateConfig(*flagToken, *flagPort, *flagRegen)

	switch cmd {
	case "token":
		printConfigSnippet(cfg)
		return
	case "install":
		if err := installService(cfg); err != nil {
			log.Fatalf("安装用户级后台自启失败: %v", err)
		}
		return
	case "uninstall":
		if err := uninstallService(cfg); err != nil {
			log.Fatalf("卸载用户级后台自启失败: %v", err)
		}
		return
	case "stop":
		if stopRunningBridge(cfg) {
			fmt.Printf("[OK] 已停止运行中的本地桥 (127.0.0.1:%d)。\n", cfg.WSPort)
		} else {
			fmt.Printf("[INFO] 未检测到运行中的本地桥 (127.0.0.1:%d)。\n", cfg.WSPort)
		}
		return
	case "doctor":
		resp, err := http.Get(fmt.Sprintf("http://127.0.0.1:%d/health", cfg.WSPort))
		if err != nil {
			fmt.Printf("[FAIL] 未检测到运行中的 agentpress-bridge (127.0.0.1:%d)，请先运行 agentpress-bridge serve 或 agentpress-bridge install\n", cfg.WSPort)
			os.Exit(1)
		}
		defer resp.Body.Close()
		var body map[string]any
		_ = json.NewDecoder(resp.Body).Decode(&body)
		out, _ := json.MarshalIndent(body, "", "  ")
		fmt.Println(string(out))
		return
	case "serve":
		if strings.TrimSpace(*flagLogFile) != "" {
			_ = os.MkdirAll(filepath.Dir(*flagLogFile), 0o700)
			if lf, err := os.OpenFile(*flagLogFile, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o600); err == nil {
				defer lf.Close()
				log.SetOutput(lf)
			}
		}
		srv := NewBridgeServer(cfg.Token)
		addr := fmt.Sprintf("127.0.0.1:%d", cfg.WSPort)
		ln, err := net.Listen("tcp", addr)
		if err != nil {
			altPort := cfg.WSPort + 1
			if altPort > 65535 {
				altPort = defaultPort + 1
			}
			log.Fatalf(
				"监听 %s 失败（可能端口已被占用）: %v\n"+
					"可改用其他空闲端口启动（会自动保存到 %s）：\n"+
					"  agentpress-bridge serve --port %d\n"+
					"随后在 Chrome 扩展弹窗将端口改为 %d 点「保存并重连」，并重新点「复制 MCP JSON 配置」更新 AI 客户端。",
				addr, err, configPath(), altPort, altPort,
			)
		}
		if strings.TrimSpace(*flagLogFile) == "" {
			printConfigSnippet(cfg)
		}
		log.Printf("[READY] AgentPress Local Bridge v%s 正在 127.0.0.1:%d 等待 Chrome 扩展与本地 MCP 客户端连接...", bridgeVersion, cfg.WSPort)
		if err := http.Serve(ln, srv.Handler()); err != nil {
			log.Fatal(err)
		}
	default:
		fmt.Println("用法: agentpress-bridge [serve | install | uninstall | stop | token | doctor] [--port 9533] [--token ap_xxx]")
		os.Exit(2)
	}
}
