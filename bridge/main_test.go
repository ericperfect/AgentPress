package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gorilla/websocket"
)

func TestSecurityGuardsAndNoPublishTools(t *testing.T) {
	srv := NewBridgeServer("ap_test_secret")
	ts := httptest.NewServer(srv.Handler())
	defer ts.Close()

	// 1. Verify NO publish tool exists anywhere in tools/list (Option A physical draft-only boundary)
	for _, tool := range listMCPTools() {
		if strings.Contains(strings.ToLower(tool.Name), "publish") {
			t.Fatalf("unexpected live-publish tool found: %s", tool.Name)
		}
	}

	// 2. /mcp rejects missing/wrong Bearer Token (401)
	resp, err := http.Post(ts.URL+"/mcp", "application/json", strings.NewReader(`{"jsonrpc":"2.0","id":1,"method":"tools/list"}`))
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 without token, got %d", resp.StatusCode)
	}
	_ = resp.Body.Close()

	// 3. /ws rejects malicious website Origin (CSWSH defense -> 403)
	wsURL := "ws" + strings.TrimPrefix(ts.URL, "http") + "/ws?token=ap_test_secret"
	hdr := http.Header{"Origin": []string{"https://evil.example.com"}}
	_, wsResp, err := websocket.DefaultDialer.Dial(wsURL, hdr)
	if err == nil || wsResp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 on malicious Origin, got err=%v status=%v", err, wsResp)
	}

	// 4. /ws rejects bad token (401)
	badTokURL := "ws" + strings.TrimPrefix(ts.URL, "http") + "/ws?token=wrong"
	_, wsResp, err = websocket.DefaultDialer.Dial(badTokURL, http.Header{"Origin": []string{"chrome-extension://abc"}})
	if err == nil || wsResp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 on wrong token, got err=%v status=%v", err, wsResp)
	}
}

func TestStreamableHTTPMCPToExtensionRoundTrip(t *testing.T) {
	token := "ap_roundtrip_token"
	srv := NewBridgeServer(token)
	ts := httptest.NewServer(srv.Handler())
	defer ts.Close()

	// Connect mock Chrome Extension
	wsURL := "ws" + strings.TrimPrefix(ts.URL, "http") + "/ws?token=" + token + "&ext_version=0.2.0"
	conn, _, err := websocket.DefaultDialer.Dial(wsURL, http.Header{"Origin": []string{"chrome-extension://testext"}})
	if err != nil {
		t.Fatalf("extension dial failed: %v", err)
	}
	defer conn.Close()

	go func() {
		for {
			_, raw, err := conn.ReadMessage()
			if err != nil {
				return
			}
			var msg map[string]any
			_ = json.Unmarshal(raw, &msg)
			if msg["type"] == "rpc_request" {
				_ = conn.WriteJSON(map[string]any{
					"type": "rpc_response",
					"id":   msg["id"],
					"ok":   true,
					"result": map[string]any{
						"platform": "xiaohongshu",
						"mode":     "fill_only",
						"echo":     msg["method"],
					},
				})
			}
		}
	}()

	callMCP := func(payload map[string]any) map[string]any {
		body, _ := json.Marshal(payload)
		req, _ := http.NewRequest(http.MethodPost, ts.URL+"/mcp", bytes.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+token)
		req.Header.Set("Content-Type", "application/json")
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("expected 200, got %d", resp.StatusCode)
		}
		var out map[string]any
		_ = json.NewDecoder(resp.Body).Decode(&out)
		return out
	}

	// 1. initialize
	initRes := callMCP(map[string]any{"jsonrpc": "2.0", "id": 1, "method": "initialize"})
	resMap := initRes["result"].(map[string]any)
	if resMap["protocolVersion"] != "2025-03-26" {
		t.Fatalf("unexpected protocolVersion: %v", resMap["protocolVersion"])
	}
	instr, _ := resMap["instructions"].(string)
	if !strings.Contains(instr, "press_read_skill") || !strings.Contains(instr, "press_check_compliance") {
		t.Fatalf("expected MCP initialize instructions with embedded workflow, got: %q", instr)
	}

	// 2. tools/list
	listRes := callMCP(map[string]any{"jsonrpc": "2.0", "id": 2, "method": "tools/list"})
	tools := listRes["result"].(map[string]any)["tools"].([]any)
	if len(tools) != 12 {
		t.Fatalf("expected 12 draft-only MCP tools (incl. press_read_skill), got %d", len(tools))
	}

	// 3. tools/call -> xhs_fill_note >20 char title rejected
	longRes := callMCP(map[string]any{
		"jsonrpc": "2.0",
		"id":      3,
		"method":  "tools/call",
		"params": map[string]any{
			"name": "xhs_fill_note",
			"arguments": map[string]any{
				"title":       "这是一个肯定超过小红书二十字硬上限的测试标题",
				"content":     "body",
				"image_paths": []string{},
			},
		},
	})
	if longRes["result"].(map[string]any)["isError"] != true {
		t.Fatalf("expected >20 char title to be rejected")
	}

	// 4. tools/call -> xhs_fill_note rejects empty image_paths cleanly
	emptyImgRes := callMCP(map[string]any{
		"jsonrpc": "2.0",
		"id":      4,
		"method":  "tools/call",
		"params": map[string]any{
			"name": "xhs_fill_note",
			"arguments": map[string]any{
				"title":       "一页1:1预览三平台插件",
				"content":     "正文测试",
				"image_paths": []string{},
			},
		},
	})
	if emptyImgRes["result"].(map[string]any)["isError"] != true {
		t.Fatalf("expected empty image_paths to be rejected")
	}

	// 5. tools/call -> press_sync_studio_draft round-trip to mock extension
	okRes := callMCP(map[string]any{
		"jsonrpc": "2.0",
		"id":      5,
		"method":  "tools/call",
		"params": map[string]any{
			"name": "press_sync_studio_draft",
			"arguments": map[string]any{
				"platforms": []string{"weixin", "zhihu", "xiaohongshu"},
			},
		},
	})
	content := okRes["result"].(map[string]any)["content"].([]any)[0].(map[string]any)["text"].(string)
	if !strings.Contains(content, `"echo": "press.sync_studio_draft"`) {
		t.Fatalf("unexpected tool result: %s", content)
	}
}

func TestHydrateNestedStudioCustomImages(t *testing.T) {
	tmp := t.TempDir()
	imgPath := filepath.Join(tmp, "custom.png")
	if err := os.WriteFile(imgPath, []byte{0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A}, 0o600); err != nil {
		t.Fatal(err)
	}
	hydrated, err := hydrateLocalImages(map[string]any{
		"themeId": "custom",
		"cover": map[string]any{
			"wechat_image_path": imgPath,
			"zhihu_image_path":  imgPath,
		},
		"xhs": map[string]any{
			"image_paths": []any{imgPath},
		},
	})
	if err != nil {
		t.Fatalf("hydrateLocalImages failed: %v", err)
	}
	coverMap := hydrated["cover"].(map[string]any)
	wcImg := coverMap["wechatImage"].(map[string]any)
	if wcImg["base64"] == "" || wcImg["mimeType"] != "image/png" {
		t.Fatalf("expected hydrated wechatImage base64/mimeType, got %v", wcImg)
	}
	zhImg := coverMap["zhihuImage"].(map[string]any)
	if zhImg["base64"] == "" {
		t.Fatalf("expected hydrated zhihuImage base64")
	}
	xhsMap := hydrated["xhs"].(map[string]any)
	customImgs := xhsMap["customImages"].([]map[string]any)
	if len(customImgs) != 1 || customImgs[0]["base64"] == "" {
		t.Fatalf("expected hydrated xhs customImages, got %v", customImgs)
	}

	// Also verify inline body image asset_paths hydration (both flat and wrapped under `draft`)
	wrapped, err := hydrateLocalImages(map[string]any{
		"draft": map[string]any{
			"wechat": map[string]any{"markdown": "![demo](assets/custom.png)"},
		},
		"asset_paths": map[string]any{
			"assets/custom.png": imgPath,
		},
	})
	if err != nil {
		t.Fatalf("hydrateLocalImages wrapped asset_paths failed: %v", err)
	}
	draftMap := wrapped["draft"].(map[string]any)
	assetsMap := draftMap["assets"].(map[string]any)
	aObj := assetsMap["assets/custom.png"].(map[string]any)
	if aObj["base64"] == "" || aObj["mimeType"] != "image/png" || aObj["name"] != "custom.png" {
		t.Fatalf("expected hydrated draft.assets['assets/custom.png'], got %v", aObj)
	}
}

func TestLoadOrCreateConfigPersistsPortAndToken(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("AGENTPRESS_CONFIG_DIR", tmp)
	t.Setenv("AGENTPRESS_WS_PORT", "")
	t.Setenv("AGENTPRESS_TOKEN", "")

	cfg1 := loadOrCreateConfig("ap_custom_port_tok", 9601, false)
	if cfg1.WSPort != 9601 || cfg1.Token != "ap_custom_port_tok" {
		t.Fatalf("unexpected initial cfg: %+v", cfg1)
	}

	// Next launch without flags must remember both port and token from config.json
	cfg2 := loadOrCreateConfig("", 0, false)
	if cfg2.WSPort != 9601 || cfg2.Token != "ap_custom_port_tok" {
		t.Fatalf("expected persisted port 9601 & token, got %+v", cfg2)
	}
}

func TestServiceTemplatesRenderCorrectly(t *testing.T) {
	vbs := renderWindowsVBS(`C:\Tools\agentpress-bridge.exe`, `C:\Users\Demo\.agentpress\bridge.log`)
	if !strings.Contains(vbs, `WScript.Shell`) || !strings.Contains(vbs, `, 0, False`) || !strings.Contains(vbs, `--log-file`) {
		t.Fatalf("unexpected Windows VBS template: %s", vbs)
	}

	plist := renderDarwinPlist("/usr/local/bin/agentpress-bridge", "/Users/demo/.agentpress/bridge.log")
	if !strings.Contains(plist, "<key>RunAtLoad</key>") || !strings.Contains(plist, darwinLabel) {
		t.Fatalf("unexpected macOS plist template: %s", plist)
	}

	unit := renderSystemdUnit("/home/demo/bin/agentpress-bridge", "/home/demo/.agentpress/bridge.log")
	if !strings.Contains(unit, "ExecStart=") || !strings.Contains(unit, "WantedBy=default.target") {
		t.Fatalf("unexpected Linux systemd template: %s", unit)
	}
}

func TestShutdownEndpointRequiresBearerToken(t *testing.T) {
	called := false
	srv := NewBridgeServer("ap_shutdown_secret")
	srv.onShutdown = func() { called = true }
	ts := httptest.NewServer(srv.Handler())
	defer ts.Close()

	// GET rejected with 405
	resp, err := http.Get(ts.URL + "/shutdown")
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusMethodNotAllowed {
		t.Fatalf("expected 405 on GET /shutdown, got %d", resp.StatusCode)
	}

	// POST without token rejected with 401
	resp, err = http.Post(ts.URL+"/shutdown", "application/json", nil)
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized || called {
		t.Fatalf("expected 401 without token, got %d (called=%v)", resp.StatusCode, called)
	}

	// POST with valid Bearer token succeeds and triggers shutdown hook
	req, _ := http.NewRequest(http.MethodPost, ts.URL+"/shutdown", nil)
	req.Header.Set("Authorization", "Bearer ap_shutdown_secret")
	resp, err = http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusOK || !called {
		t.Fatalf("expected 200 and called=true, got %d (called=%v)", resp.StatusCode, called)
	}
}

func TestEmbeddedSkillsWorkWithoutExtensionConnected(t *testing.T) {
	token := "ap_skill_test_tok"
	srv := NewBridgeServer(token)
	ts := httptest.NewServer(srv.Handler())
	defer ts.Close()

	callSkill := func(topic string) map[string]any {
		body, _ := json.Marshal(map[string]any{
			"jsonrpc": "2.0",
			"id":      1,
			"method":  "tools/call",
			"params": map[string]any{
				"name":      "press_read_skill",
				"arguments": map[string]any{"topic": topic},
			},
		})
		req, _ := http.NewRequest(http.MethodPost, ts.URL+"/mcp", bytes.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+token)
		req.Header.Set("Content-Type", "application/json")
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		var out map[string]any
		_ = json.NewDecoder(resp.Body).Decode(&out)
		return out["result"].(map[string]any)
	}

	for _, tc := range []struct {
		topic   string
		mustHit string
	}{
		{"workflow", "press_sync_studio_draft"},
		{"platforms", "最多 3 个精准话题"},
		{"cards", `"type": "showcase"`},
		{"all", "asset_paths"},
	} {
		res := callSkill(tc.topic)
		if res["isError"] == true {
			t.Fatalf("press_read_skill(%q) unexpectedly errored: %v", tc.topic, res)
		}
		txt := res["content"].([]any)[0].(map[string]any)["text"].(string)
		if !strings.Contains(txt, tc.mustHit) {
			t.Fatalf("press_read_skill(%q) missing %q", tc.topic, tc.mustHit)
		}
	}

	bad := callSkill("nonexistent")
	if bad["isError"] != true {
		t.Fatalf("expected unknown skill topic to return isError=true, got %v", bad)
	}
}
