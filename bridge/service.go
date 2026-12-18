package main

import (
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

const (
	winRunRegKey   = `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`
	winRunRegValue = "AgentPressBridge"
	darwinLabel    = "com.ericperfect.agentpress"
	linuxUnitName  = "agentpress-bridge.service"
)

func agentPressDataDir() string {
	return filepath.Dir(configPath())
}

func defaultLogPath() string {
	return filepath.Join(agentPressDataDir(), "bridge.log")
}

func windowsVBSPath() string {
	return filepath.Join(agentPressDataDir(), "launch-bridge.vbs")
}

func darwinPlistPath() string {
	home, _ := os.UserHomeDir()
	return filepath.Join(home, "Library", "LaunchAgents", darwinLabel+".plist")
}

func linuxServicePath() string {
	home, _ := os.UserHomeDir()
	return filepath.Join(home, ".config", "systemd", "user", linuxUnitName)
}

func escapeVBSString(s string) string {
	return strings.ReplaceAll(s, `"`, `""`)
}

func renderWindowsVBS(exePath, logPath string) string {
	cmd := fmt.Sprintf(`"%s" serve --log-file "%s"`, exePath, logPath)
	return fmt.Sprintf("Set sh = CreateObject(\"WScript.Shell\")\r\nsh.Run \"%s\", 0, False\r\n", escapeVBSString(cmd))
}

func escapeXML(s string) string {
	r := strings.NewReplacer(
		"&", "&amp;",
		"<", "&lt;",
		">", "&gt;",
		`"`, "&quot;",
		"'", "&apos;",
	)
	return r.Replace(s)
}

func renderDarwinPlist(exePath, logPath string) string {
	return fmt.Sprintf(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>%s</string>
  <key>ProgramArguments</key>
  <array>
    <string>%s</string>
    <string>serve</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>%s</string>
  <key>StandardErrorPath</key>
  <string>%s</string>
</dict>
</plist>
`, darwinLabel, escapeXML(exePath), escapeXML(logPath), escapeXML(logPath))
}

func renderSystemdUnit(exePath, logPath string) string {
	return fmt.Sprintf(`[Unit]
Description=AgentPress Local MCP Bridge (127.0.0.1, Draft-Only)
After=network.target

[Service]
Type=simple
ExecStart="%s" serve --log-file "%s"
Restart=on-failure
RestartSec=3

[Install]
WantedBy=default.target
`, exePath, logPath)
}

func isBridgeHealthy(port int) bool {
	client := &http.Client{Timeout: 800 * time.Millisecond}
	resp, err := client.Get(fmt.Sprintf("http://127.0.0.1:%d/health", port))
	if err != nil {
		return false
	}
	_ = resp.Body.Close()
	return resp.StatusCode == http.StatusOK
}

func stopRunningBridge(cfg localConfig) bool {
	client := &http.Client{Timeout: 2 * time.Second}
	req, err := http.NewRequest(http.MethodPost, fmt.Sprintf("http://127.0.0.1:%d/shutdown", cfg.WSPort), nil)
	if err != nil {
		return false
	}
	req.Header.Set("Authorization", "Bearer "+cfg.Token)
	resp, err := client.Do(req)
	if err != nil {
		return false
	}
	_ = resp.Body.Close()
	return resp.StatusCode == http.StatusOK
}

func waitForBridgeHealth(port int, timeout time.Duration) bool {
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		if isBridgeHealthy(port) {
			return true
		}
		time.Sleep(200 * time.Millisecond)
	}
	return false
}

func installService(cfg localConfig) error {
	exePath, err := os.Executable()
	if err != nil {
		return fmt.Errorf("无法定位当前可执行文件路径: %w", err)
	}
	if resolved, err := filepath.EvalSymlinks(exePath); err == nil {
		exePath = resolved
	}
	dataDir := agentPressDataDir()
	if err := os.MkdirAll(dataDir, 0o700); err != nil {
		return fmt.Errorf("创建配置目录失败: %w", err)
	}
	logPath := defaultLogPath()

	// Persist current port & token to config.json so the autostart daemon reads the exact same config
	if err := saveConfigFile(cfg); err != nil {
		return fmt.Errorf("保存本地配置失败: %w", err)
	}

	// Stop any stale instance running on the same port before launching the freshly installed service
	if isBridgeHealthy(cfg.WSPort) {
		_ = stopRunningBridge(cfg)
		time.Sleep(450 * time.Millisecond)
	}

	switch runtime.GOOS {
	case "windows":
		vbsPath := windowsVBSPath()
		if err := os.WriteFile(vbsPath, []byte(renderWindowsVBS(exePath, logPath)), 0o600); err != nil {
			return fmt.Errorf("写入后台启动脚本失败: %w", err)
		}
		runVal := fmt.Sprintf(`wscript.exe "%s"`, vbsPath)
		out, err := exec.Command("reg.exe", "add", winRunRegKey, "/v", winRunRegValue, "/t", "REG_SZ", "/d", runVal, "/f").CombinedOutput()
		if err != nil {
			return fmt.Errorf("注册当前用户开机自启失败: %w (%s)", err, strings.TrimSpace(string(out)))
		}
		if err := exec.Command("wscript.exe", vbsPath).Start(); err != nil {
			return fmt.Errorf("立即拉起后台进程失败: %w", err)
		}
		fmt.Printf("[OK] 已注册 Windows 当前用户开机自启（无需管理员权限，无黑框）：\n")
		fmt.Printf("     启动项 : %s\\%s\n", winRunRegKey, winRunRegValue)
		fmt.Printf("     启动脚本: %s\n", vbsPath)

	case "darwin":
		plist := darwinPlistPath()
		if err := os.MkdirAll(filepath.Dir(plist), 0o755); err != nil {
			return fmt.Errorf("创建 LaunchAgents 目录失败: %w", err)
		}
		if err := os.WriteFile(plist, []byte(renderDarwinPlist(exePath, logPath)), 0o644); err != nil {
			return fmt.Errorf("写入 LaunchAgent plist 失败: %w", err)
		}
		_ = exec.Command("launchctl", "unload", plist).Run()
		if out, err := exec.Command("launchctl", "load", "-w", plist).CombinedOutput(); err != nil {
			return fmt.Errorf("launchctl 加载失败: %w (%s)", err, strings.TrimSpace(string(out)))
		}
		fmt.Printf("[OK] 已注册 macOS LaunchAgent 用户级开机自启：\n")
		fmt.Printf("     配置路径: %s\n", plist)

	case "linux":
		unit := linuxServicePath()
		if err := os.MkdirAll(filepath.Dir(unit), 0o755); err != nil {
			return fmt.Errorf("创建 systemd 用户目录失败: %w", err)
		}
		if err := os.WriteFile(unit, []byte(renderSystemdUnit(exePath, logPath)), 0o644); err != nil {
			return fmt.Errorf("写入 systemd 服务文件失败: %w", err)
		}
		_ = exec.Command("systemctl", "--user", "daemon-reload").Run()
		if out, err := exec.Command("systemctl", "--user", "enable", "--now", linuxUnitName).CombinedOutput(); err != nil {
			return fmt.Errorf("systemctl enable 失败: %w (%s)", err, strings.TrimSpace(string(out)))
		}
		fmt.Printf("[OK] 已注册 Linux systemd 用户级开机自启：\n")
		fmt.Printf("     服务文件: %s\n", unit)

	default:
		return fmt.Errorf("当前系统 %s 暂不支持自动注册服务，请手动运行 `agentpress-bridge serve`", runtime.GOOS)
	}

	fmt.Printf("     运行日志: %s\n", logPath)
	if waitForBridgeHealth(cfg.WSPort, 4*time.Second) {
		fmt.Printf("     后台状态: 运行中 (http://127.0.0.1:%d/health)\n\n", cfg.WSPort)
	} else {
		fmt.Printf("     后台状态: 已注册（如端口 %d 被占用，请查看 %s 或改用 --port <空闲端口> 重新 install）\n\n", cfg.WSPort, logPath)
	}
	printConfigSnippet(cfg)
	return nil
}

func uninstallService(cfg localConfig) error {
	stopped := stopRunningBridge(cfg)
	switch runtime.GOOS {
	case "windows":
		_ = exec.Command("reg.exe", "delete", winRunRegKey, "/v", winRunRegValue, "/f").Run()
		_ = os.Remove(windowsVBSPath())
		fmt.Printf("[OK] 已移除 Windows 开机自启注册项 (%s\\%s) 与启动脚本。\n", winRunRegKey, winRunRegValue)

	case "darwin":
		plist := darwinPlistPath()
		_ = exec.Command("launchctl", "unload", "-w", plist).Run()
		_ = os.Remove(plist)
		fmt.Printf("[OK] 已卸载 macOS LaunchAgent (%s)。\n", plist)

	case "linux":
		unit := linuxServicePath()
		_ = exec.Command("systemctl", "--user", "disable", "--now", linuxUnitName).Run()
		_ = os.Remove(unit)
		_ = exec.Command("systemctl", "--user", "daemon-reload").Run()
		fmt.Printf("[OK] 已卸载 Linux systemd 用户服务 (%s)。\n", unit)

	default:
		fmt.Printf("[INFO] 当前系统 %s 无需卸载系统服务项。\n", runtime.GOOS)
	}

	if stopped {
		fmt.Printf("[OK] 已优雅停止运行中的本地桥 (127.0.0.1:%d)。\n", cfg.WSPort)
	} else {
		fmt.Printf("[INFO] 当前 127.0.0.1:%d 未检测到运行中的桥接进程（已清理自启项）。\n", cfg.WSPort)
	}
	return nil
}
