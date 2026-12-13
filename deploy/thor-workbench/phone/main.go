package main

import (
	"bytes"
	"compress/gzip"
	"context"
	"crypto/tls"
	"crypto/x509"
	"embed"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/netip"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

//go:embed web/* guest.py
var files embed.FS

type guest struct {
	config string
	mu     sync.Mutex
	cmd    *exec.Cmd
	input  io.WriteCloser
	output *json.Decoder
}

// Only this fixed program runs in Cage. Browser requests travel over stdin.
func (g *guest) start() error {
	script, _ := files.ReadFile("guest.py")
	command := "exec /usr/bin/python3 -I -u -c '" + strings.ReplaceAll(string(script), "'", "'\\''") + "'"
	cmd := exec.Command("ssh", "-T", "-F", g.config, "-o", "BatchMode=yes", "-o", "ConnectTimeout=4", "-o", "ClearAllForwardings=yes", "cage-container", command)
	in, err := cmd.StdinPipe()
	if err != nil {
		return err
	}
	out, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	if err = cmd.Start(); err != nil {
		return err
	}
	g.cmd, g.input, g.output = cmd, in, json.NewDecoder(out)
	return nil
}

type query struct {
	ID      string `json:"id"`
	View    string `json:"view"`
	Target  string `json:"target"`
	Screen  string `json:"screen"`
	Key     string `json:"key"`
	Text    string `json:"text"`
	Action  string `json:"action"`
	Kind    string `json:"kind"`
	Version string `json:"version"`
}

func (g *guest) call(ctx context.Context, q query) (json.RawMessage, error) {
	if !g.mu.TryLock() {
		return nil, fmt.Errorf("busy")
	}
	defer g.mu.Unlock()
	if ctx.Err() != nil {
		return nil, ctx.Err()
	}
	if g.cmd == nil {
		if err := g.start(); err != nil {
			return nil, err
		}
	}
	cmd := g.cmd
	timer := time.AfterFunc(9*time.Second, func() { cmd.Process.Kill() })
	defer timer.Stop()
	var result json.RawMessage
	err := json.NewEncoder(g.input).Encode(q)
	if err == nil {
		err = g.output.Decode(&result)
	}
	if err != nil {
		// Never retry an input after an ambiguous disconnect.
		cmd.Process.Kill()
		cmd.Wait()
		g.cmd = nil
	}
	return result, err
}

type app struct {
	host    string
	origin  string
	allowed []netip.Prefix
	client  *http.Client
	bridge  *guest
}

func (a *app) cage(r *http.Request, path string, body []byte) (*http.Response, error) {
	method := "GET"
	if body != nil {
		method = "POST"
	}
	req, err := http.NewRequestWithContext(r.Context(), method, a.origin+path, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	if c, err := r.Cookie("cage_session_17777"); err == nil {
		req.AddCookie(c)
	}
	req.Header.Set("Origin", a.origin)
	req.Header.Set("Content-Type", "application/json")
	return a.client.Do(req)
}

func (a *app) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("Cache-Control", "no-store")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'")
	fail := func(status int) { http.Error(w, http.StatusText(status), status) }
	peer, err := netip.ParseAddrPort(r.RemoteAddr)
	ok := false
	for _, p := range a.allowed {
		if p.Contains(peer.Addr().Unmap()) {
			ok = true
		}
	}
	if err != nil || !ok || r.Host != a.host {
		fail(403)
		return
	}
	if r.Method == "GET" {
		name := r.URL.Path
		if name == "/" {
			name = "/index.html"
		}
		if scenePaths[name] {
			a.artwork(w, r)
			return
		}
		switch name {
		case "/index.html", "/themes.json", "/themes.js", "/app.js", "/style.css", "/icon.svg":
			data, _ := files.ReadFile("web" + name)
			http.ServeContent(w, r, name, time.Time{}, bytes.NewReader(data))
		default:
			fail(404)
		}
		return
	}
	if r.Method != "POST" || r.Header.Get("Origin") != "https://"+a.host || r.Header.Get("Content-Type") != "application/json" || r.Header.Get("X-Herdr-Mobile") != "1" {
		fail(403)
		return
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 64000))
	if err != nil {
		fail(413)
		return
	}
	h.Set("Content-Type", "application/json")
	switch r.URL.Path {
	case "/api/session", "/cage-lan/translate":
		res, err := a.cage(r, r.URL.Path, body)
		if err != nil {
			fail(502)
			return
		}
		defer res.Body.Close()
		if r.URL.Path == "/api/session" {
			if res.StatusCode != 200 {
				fail(res.StatusCode)
				return
			}
			for _, c := range res.Cookies() {
				if c.Name == "cage_session_17777" {
					c.Secure, c.HttpOnly, c.SameSite = true, true, http.SameSiteStrictMode
					http.SetCookie(w, c)
					io.WriteString(w, `{"ok":true}`)
					return
				}
			}
			fail(502)
			return
		}
		w.WriteHeader(res.StatusCode)
		io.Copy(w, io.LimitReader(res.Body, 250000))
	case "/api/theme", "/api/state", "/api/input":
		var q query
		if json.Unmarshal(body, &q) != nil {
			fail(400)
			return
		}
		if r.URL.Path != "/api/input" {
			q.Action = "read"
		} else if q.Action == "create" {
			if q.Kind != "claude" && q.Kind != "shell" {
				fail(400)
				return
			}
			q = query{Action: "create", ID: q.ID, Kind: q.Kind}
		} else if q.Action != "send" && q.Action != "fill" && q.Action != "key" {
			fail(400)
			return
		}
		res, err := a.cage(r, "/api/settings", nil)
		if err != nil {
			fail(502)
			return
		}
		io.Copy(io.Discard, io.LimitReader(res.Body, 1<<20))
		res.Body.Close()
		if res.StatusCode != 200 {
			fail(res.StatusCode)
			return
		}
		if r.URL.Path == "/api/theme" {
			a.appearance(w, r)
			return
		}
		out, err := a.bridge.call(r.Context(), q)
		if err != nil {
			fail(503)
			return
		}
		if q.Action == "read" && len(out) > 1024 && acceptsGzip(r) {
			w.Header().Set("Content-Encoding", "gzip")
			z := gzip.NewWriter(w)
			z.Write(out)
			z.Close()
			return
		}
		w.Write(out)
	default:
		fail(404)
	}
}

func acceptsGzip(r *http.Request) bool {
	for _, enc := range strings.Split(r.Header.Get("Accept-Encoding"), ",") {
		if strings.TrimSpace(enc) == "gzip" {
			return true
		}
	}
	return false
}

func privatePrefix(p netip.Prefix) bool {
	if !p.IsValid() || !p.Addr().Is4() || p != p.Masked() {
		return false
	}
	for _, network := range []string{"10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"} {
		base := netip.MustParsePrefix(network)
		if p.Bits() >= base.Bits() && base.Contains(p.Addr()) {
			return true
		}
	}
	return false
}

func main() {
	home, err := os.UserHomeDir()
	if err != nil {
		log.Fatal(err)
	}
	dir := filepath.Join(home, ".config/cage-launcher")
	var cfg struct {
		Listen  string
		Allowed []netip.Prefix `json:"allow_cidrs"`
	}
	raw, err := os.ReadFile(filepath.Join(dir, "lan.json"))
	if err != nil || json.Unmarshal(raw, &cfg) != nil {
		log.Fatal("Invalid Cage configuration")
	}
	lan, err := netip.ParseAddrPort(cfg.Listen)
	if err != nil || !lan.Addr().Is4() || !lan.Addr().IsPrivate() || lan.Port() != 17777 {
		log.Fatal("Expected private Cage LAN address on 17777")
	}
	for _, p := range cfg.Allowed {
		if !privatePrefix(p) {
			log.Fatal("Invalid LAN prefix")
		}
	}
	crt, key := filepath.Join(dir, "tls/server.crt"), filepath.Join(dir, "tls/server.key")
	pem, err := os.ReadFile(crt)
	pool := x509.NewCertPool()
	if err != nil || !pool.AppendCertsFromPEM(pem) {
		log.Fatal("Missing Cage certificate")
	}
	client := &http.Client{
		Transport:     &http.Transport{TLSClientConfig: &tls.Config{RootCAs: pool}},
		Timeout:       95 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
	a := &app{
		host:    netip.AddrPortFrom(lan.Addr(), 17779).String(),
		origin:  "https://" + cfg.Listen,
		allowed: cfg.Allowed,
		client:  client,
		bridge:  &guest{config: filepath.Join(home, ".claude-cage/state/container/environment/ssh.config")},
	}
	srv := &http.Server{
		Addr:           a.host,
		Handler:        a,
		ReadTimeout:    10 * time.Second,
		WriteTimeout:   105 * time.Second,
		IdleTimeout:    60 * time.Second,
		MaxHeaderBytes: 16384,
		TLSConfig:      &tls.Config{MinVersion: tls.VersionTLS12},
	}
	log.Fatal(srv.ListenAndServeTLS(crt, key))
}
