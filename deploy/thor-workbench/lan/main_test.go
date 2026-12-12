package main

import (
	"bufio"
	"crypto/sha1"
	"crypto/tls"
	"encoding/base64"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"net/url"
	"os"
	"strings"
	"testing"
)

var testConfig = config{Listen: "192.168.50.138:17777", AllowCIDRs: []string{"192.168.50.0/24", "192.168.51.0/24"}}

var testAllowed = []netip.Prefix{netip.MustParsePrefix("192.168.50.0/24"), netip.MustParsePrefix("192.168.51.0/24")}

func testHandler(t *testing.T, backend http.Handler) http.Handler {
	t.Helper()
	upstream := httptest.NewServer(backend)
	t.Cleanup(upstream.Close)
	target, _ := url.Parse(upstream.URL)
	return lanHandler(testConfig, testAllowed, target, nil)
}

func TestAccessBoundary(t *testing.T) {
	for _, tc := range []struct {
		name, peer, host, origin, method, path, upgrade, fetchSite string
	}{
		{name: "outside LAN", peer: "203.0.113.10:50000"},
		{name: "script outside LAN", peer: "203.0.113.10:50000", path: terminalPastePath},
		{name: "other private subnet", peer: "192.168.52.3:50000"},
		{name: "loopback is not LAN", peer: "127.0.0.1:50000"},
		{name: "wrong Host", host: "other.example:17777"},
		{name: "foreign Origin", origin: "https://other.example"},
		{name: "missing POST Origin", method: "POST"},
		{name: "missing WebSocket Origin", upgrade: "websocket"},
		{name: "cross-site GET", fetchSite: "cross-site"},
		{name: "launcher", path: "/api/launch"},
		{name: "handoff", path: "/api/handoff"},
		{name: "desktop owner", path: "/api/desktop-owner"},
		{name: "trusted login", path: "/api/desktop-local/trusted-login"},
		{name: "normalized launcher", path: "/x/../api/launch"},
		{name: "encoded launcher", path: "/api/%6caunch"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := testHandler(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				t.Error("request crossed the LAN boundary")
			}))
			method, p := tc.method, tc.path
			if method == "" {
				method = "GET"
			}
			if p == "" {
				p = "/api/status"
			}
			r := httptest.NewRequest(method, "https://"+testConfig.Listen+p, nil)
			r.RemoteAddr = "192.168.50.25:50000"
			if tc.peer != "" {
				r.RemoteAddr = tc.peer
			}
			if tc.host != "" {
				r.Host = tc.host
			}
			r.Header.Set("Origin", tc.origin)
			r.Header.Set("Upgrade", tc.upgrade)
			r.Header.Set("Sec-Fetch-Site", tc.fetchSite)
			// A forged forwarding header must not override the real peer address.
			r.Header.Set("X-Forwarded-For", "192.168.50.25")
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			if w.Code != http.StatusForbidden {
				t.Fatalf("status = %d", w.Code)
			}
		})
	}
}

func TestSessionHeaders(t *testing.T) {
	h := testHandler(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != "localhost:17777" || r.Header.Get("Origin") != backendOrigin {
			t.Errorf("backend Host/Origin rewrite failed")
		}
		if r.Header.Get("X-Forwarded-For") != "" {
			t.Error("forwarding header reached backend")
		}
		body, _ := io.ReadAll(r.Body)
		if string(body) != `{"token":"test-ticket"}` {
			t.Error("session body changed")
		}
		http.SetCookie(w, &http.Cookie{Name: "cage_session_17777", Value: "test-session", Path: "/", HttpOnly: true, SameSite: http.SameSiteStrictMode})
		w.Header().Set("Content-Security-Policy", "default-src 'self'; connect-src 'self' ws://localhost:17777; frame-ancestors 'none'")
		w.Write([]byte(`{"ok":true}`))
	}))
	r := httptest.NewRequest("POST", "https://"+testConfig.Listen+"/api/session", strings.NewReader(`{"token":"test-ticket"}`))
	r.RemoteAddr = "192.168.50.25:50000"
	r.Header.Set("Origin", "https://"+testConfig.Listen)
	r.Header.Set("X-Forwarded-For", "203.0.113.10")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	response := w.Result()
	if response.StatusCode != 200 {
		t.Fatalf("status = %d", response.StatusCode)
	}
	cookies := response.Cookies()
	if len(cookies) != 1 || !cookies[0].Secure || !cookies[0].HttpOnly || cookies[0].SameSite != http.SameSiteStrictMode {
		t.Fatal("session cookie protections lost")
	}
	csp := response.Header.Get("Content-Security-Policy")
	if !strings.Contains(csp, "wss://"+testConfig.Listen) || strings.Contains(csp, "ws://localhost") || !strings.Contains(csp, "frame-ancestors 'none'") {
		t.Fatal("WebSocket CSP rewrite weakened the policy")
	}
}

func TestWebSocketUpgrade(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Origin") != backendOrigin {
			t.Error("WebSocket Origin not rewritten")
		}
		conn, _, err := w.(http.Hijacker).Hijack()
		if err != nil {
			t.Error(err)
			return
		}
		defer conn.Close()
		// RFC 6455 mandates SHA-1 for this public handshake value.
		digest := sha1.Sum([]byte(r.Header.Get("Sec-WebSocket-Key") + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"))
		fmt.Fprintf(conn, "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: %s\r\n\r\n", base64.StdEncoding.EncodeToString(digest[:]))
		conn.Write([]byte{0x81, 2, 'o', 'k'})
	}))
	defer upstream.Close()
	target, _ := url.Parse(upstream.URL)
	front := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		r.RemoteAddr = "192.168.50.25:50000"
		lanHandler(testConfig, testAllowed, target, nil).ServeHTTP(w, r)
	}))
	defer front.Close()
	conn, err := net.Dial("tcp", strings.TrimPrefix(front.URL, "http://"))
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	fmt.Fprintf(conn, "GET /socket HTTP/1.1\r\nHost: %s\r\nOrigin: https://%s\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n", testConfig.Listen, testConfig.Listen)
	reader := bufio.NewReader(conn)
	response, err := http.ReadResponse(reader, nil)
	if err != nil {
		t.Fatal(err)
	}
	if response.StatusCode != 101 {
		t.Fatalf("status = %d", response.StatusCode)
	}
	frame := make([]byte, 4)
	if _, err := io.ReadFull(reader, frame); err != nil || string(frame[2:]) != "ok" {
		t.Fatalf("WebSocket frame forwarding failed: %v", err)
	}
}

func TestCertificatePersists(t *testing.T) {
	dir := t.TempDir()
	cert, key, err := certificate(dir, "192.168.50.138")
	if err != nil {
		t.Fatal(err)
	}
	before, _ := os.ReadFile(cert)
	if _, _, err := certificate(dir, "192.168.50.138"); err != nil {
		t.Fatal(err)
	}
	after, _ := os.ReadFile(cert)
	if string(before) != string(after) {
		t.Fatal("certificate changed across startup")
	}
	if _, err := tls.LoadX509KeyPair(cert, key); err != nil {
		t.Fatal(err)
	}
	info, _ := os.Stat(key)
	if info.Mode().Perm() != 0600 {
		t.Fatal("private key permissions are not 0600")
	}
	if _, _, err := certificate(dir, "192.168.50.139"); err == nil {
		t.Fatal("wrong certificate hostname accepted")
	}
}

func TestRoutedLANAccess(t *testing.T) {
	allowed, err := testConfig.validate()
	if err != nil {
		t.Fatal(err)
	}
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}))
	defer upstream.Close()
	target, _ := url.Parse(upstream.URL)
	h := lanHandler(testConfig, allowed, target, nil)
	for _, peer := range []string{"192.168.50.25:50000", "192.168.51.3:50000"} {
		r := httptest.NewRequest("GET", "https://"+testConfig.Listen+"/", nil)
		r.RemoteAddr = peer
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != http.StatusNoContent {
			t.Errorf("configured LAN peer %s received %d", peer, w.Code)
		}
	}
}

func TestInvalidLANConfiguration(t *testing.T) {
	for _, cidrs := range [][]string{
		nil,
		{"192.168.51.0/24"},
		{"192.168.50.0/24", "0.0.0.0/0"},
		{"192.168.50.0/24", "203.0.113.0/24"},
		{"192.168.50.0/24", "fd00::/64"},
	} {
		if _, err := (config{Listen: testConfig.Listen, AllowCIDRs: cidrs}).validate(); err == nil {
			t.Errorf("unsafe or unusable subnets accepted: %v", cidrs)
		}
	}
}

func TestWorkbenchPasteScript(t *testing.T) {
	const html = `<html><head><link rel="icon" type="image/png" href="/cage.png"><script type="module" src="/assets/main.js"></script></head><body></body></html>`
	h := testHandler(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" && r.Header.Get("Accept-Encoding") != "identity" {
			t.Error("HTML request must not negotiate compressed content")
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("ETag", "upstream-html")
		w.Header().Set("Content-Security-Policy", "script-src 'self'; object-src 'none'")
		w.Write([]byte(html))
	}))
	for _, p := range []string{"/", "/api/example", terminalPastePath, swallowPath, starlightPath} {
		r := httptest.NewRequest("GET", "https://"+testConfig.Listen+p, nil)
		r.RemoteAddr = "192.168.51.3:50000"
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != 200 {
			t.Fatalf("path %s status = %d", p, w.Code)
		}
		body := w.Body.String()
		switch p {
		case "/":
			if !strings.Contains(body, `type="image/svg+xml" href="`+swallowPath+`"`) {
				t.Error("missing paper swallow favicon")
			}
			if !strings.Contains(body, terminalPastePath) || strings.Index(body, terminalPastePath) > strings.Index(body, "type=\"module\"") {
				t.Error("paste handler was not loaded before Cage modules")
			}
			if w.Header().Get("ETag") != "" || w.Result().ContentLength != int64(len(body)) {
				t.Error("rewritten HTML has stale length or validation headers")
			}
			if w.Header().Get("Content-Security-Policy") != "script-src 'self'; object-src 'none'" {
				t.Error("paste compatibility script must not weaken CSP")
			}
		case "/api/example":
			if body != html {
				t.Error("API response was modified")
			}
		case swallowPath, starlightPath:
			want := paperSwallow
			if p == starlightPath {
				want = starlight
			}
			if body != string(want) || w.Header().Get("Content-Type") != "image/svg+xml" {
				t.Error("wrong workbench mark")
			}
		case terminalPastePath:
			if body != string(terminalPasteJS) || !strings.HasPrefix(w.Header().Get("Content-Type"), "text/javascript") {
				t.Error("wrong clipboard compatibility script")
			}
		}
	}
}
