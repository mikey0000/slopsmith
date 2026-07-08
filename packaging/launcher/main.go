// Slopsmith desktop launcher.
//
// Sits at the root of the portable bundle (next to resources/) and:
//  1. picks a port (PORT env, -port flag, 8000, or the next free one),
//  2. wires HOST / CONFIG_DIR / LOG_FILE / PYTHONPATH defaults,
//  3. starts the bundled CPython on resources/slopsmith/main.py,
//  4. waits for /api/version to answer, then opens the browser,
//  5. forwards Ctrl+C / SIGTERM to the server and exits with its code.
//
// No third-party dependencies — builds with a bare Go toolchain.
package main

import (
	"flag"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"syscall"
	"time"
)

func fatal(format string, args ...any) {
	fmt.Fprintf(os.Stderr, "slopsmith: "+format+"\n", args...)
	if runtime.GOOS == "windows" {
		// Double-clicked console windows vanish on exit; leave the error
		// on screen long enough to read.
		time.Sleep(15 * time.Second)
	}
	os.Exit(1)
}

func getenvDefault(key, def string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return def
}

// pythonPath returns the bundled interpreter for this OS's
// python-build-standalone install_only layout.
func pythonPath(resources string) string {
	if runtime.GOOS == "windows" {
		return filepath.Join(resources, "python", "python.exe")
	}
	return filepath.Join(resources, "python", "bin", "python3")
}

func defaultConfigDir() string {
	if runtime.GOOS == "windows" {
		if appData := os.Getenv("APPDATA"); appData != "" {
			return filepath.Join(appData, "Slopsmith")
		}
	}
	if xdg := os.Getenv("XDG_DATA_HOME"); xdg != "" {
		return filepath.Join(xdg, "slopsmith")
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return "slopsmith-data"
	}
	return filepath.Join(home, ".local", "share", "slopsmith")
}

// pickPort honours an explicit choice, otherwise prefers 8000 and falls back
// to an OS-assigned free port (so a second instance still starts).
func pickPort(explicit int) int {
	if explicit > 0 {
		return explicit
	}
	if env := os.Getenv("PORT"); env != "" {
		if p, err := strconv.Atoi(strings.TrimSpace(env)); err == nil && p > 0 {
			return p
		}
	}
	for _, candidate := range []int{8000} {
		l, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", candidate))
		if err == nil {
			l.Close()
			return candidate
		}
	}
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return 8000
	}
	defer l.Close()
	return l.Addr().(*net.TCPAddr).Port
}

func openBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	case "darwin":
		cmd = exec.Command("open", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	if err := cmd.Start(); err != nil {
		fmt.Printf("slopsmith: could not open a browser automatically — visit %s\n", url)
	}
}

func waitReady(url string, child *exec.Cmd, done <-chan error) bool {
	client := &http.Client{Timeout: 2 * time.Second}
	deadline := time.Now().Add(120 * time.Second)
	for time.Now().Before(deadline) {
		select {
		case err := <-done:
			// Server exited before it ever answered.
			if err != nil {
				fatal("server exited during startup: %v", err)
			}
			fatal("server exited during startup")
		case <-time.After(300 * time.Millisecond):
		}
		resp, err := client.Get(url)
		if err == nil {
			resp.Body.Close()
			if resp.StatusCode < 500 {
				return true
			}
		}
	}
	return false
}

func main() {
	portFlag := flag.Int("port", 0, "port to listen on (default: PORT env, 8000, or next free)")
	noBrowser := flag.Bool("no-browser", false, "do not open a browser once the server is up")
	flag.Parse()

	exe, err := os.Executable()
	if err != nil {
		fatal("cannot locate executable: %v", err)
	}
	root, err := filepath.EvalSymlinks(filepath.Dir(exe))
	if err != nil {
		root = filepath.Dir(exe)
	}
	resources := filepath.Join(root, "resources")
	appDir := filepath.Join(resources, "slopsmith")
	python := pythonPath(resources)

	if _, err := os.Stat(python); err != nil {
		fatal("bundled python not found at %s — is the bundle intact?", python)
	}
	if _, err := os.Stat(filepath.Join(appDir, "main.py")); err != nil {
		fatal("application not found at %s — is the bundle intact?", appDir)
	}

	host := getenvDefault("HOST", "127.0.0.1")
	port := pickPort(*portFlag)
	configDir := getenvDefault("CONFIG_DIR", defaultConfigDir())
	logFile := getenvDefault("LOG_FILE", filepath.Join(configDir, "logs", "slopsmith.log"))

	sep := string(os.PathListSeparator)
	pythonPathEnv := filepath.Join(appDir, "lib") + sep + appDir
	if existing := os.Getenv("PYTHONPATH"); existing != "" {
		pythonPathEnv += sep + existing
	}

	cmd := exec.Command(python, "main.py")
	cmd.Dir = appDir
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	cmd.Env = append(os.Environ(),
		"HOST="+host,
		"PORT="+strconv.Itoa(port),
		"CONFIG_DIR="+configDir,
		"LOG_FILE="+logFile,
		"PYTHONPATH="+pythonPathEnv,
		"PYTHONNOUSERSITE=1",
		"PYTHONUNBUFFERED=1",
	)

	browseHost := host
	if browseHost == "0.0.0.0" || browseHost == "::" || browseHost == "" {
		browseHost = "127.0.0.1"
	}
	url := fmt.Sprintf("http://%s:%d", browseHost, port)

	fmt.Printf("slopsmith: starting server on %s (config: %s)\n", url, configDir)
	if err := cmd.Start(); err != nil {
		fatal("could not start bundled python: %v", err)
	}

	done := make(chan error, 1)
	go func() { done <- cmd.Wait() }()

	// Forward termination signals so closing the launcher stops the server.
	sig := make(chan os.Signal, 2)
	signal.Notify(sig, os.Interrupt, syscall.SIGTERM)
	go func() {
		<-sig
		if cmd.Process != nil {
			_ = cmd.Process.Kill()
		}
	}()

	if waitReady(url+"/api/version", cmd, done) {
		fmt.Printf("slopsmith: ready — %s\n", url)
		if !*noBrowser && os.Getenv("SLOPSMITH_NO_BROWSER") == "" {
			openBrowser(url)
		}
	} else {
		fmt.Printf("slopsmith: server has not answered yet; it may still be starting — %s\n", url)
	}

	err = <-done
	if exitErr, ok := err.(*exec.ExitError); ok {
		os.Exit(exitErr.ExitCode())
	}
	if err != nil {
		fatal("server error: %v", err)
	}
}
