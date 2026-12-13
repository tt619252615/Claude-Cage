package main

import (
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"
)

func TestAccess(t *testing.T) {
	calls := 0
	cage := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		if r.URL.Path == "/api/session" {
			http.SetCookie(w, &http.Cookie{Name: "cage_session_17777", Value: "test", Path: "/"})
			return
		}
		if r.URL.Path != "/api/settings" && r.URL.Path != "/cage-lan/translate" {
			t.Error(r.URL.Path)
		}
		if r.Header.Get("Cookie") != "cage_session_17777=test" {
			w.WriteHeader(401)
			return
		}
		if r.URL.Path == "/api/settings" {
			w.WriteHeader(423)
			return
		}
		w.Write([]byte(`{"translation":"expected"}`))
	}))
	defer cage.Close()
	a := app{host: "192.168.1.5:17779", origin: cage.URL, client: cage.Client(), allowed: []netip.Prefix{netip.MustParsePrefix("192.168.1.0/24")}}
	request := func(path string) *http.Request {
		r := httptest.NewRequest("POST", "https://"+a.host+path, strings.NewReader("{}"))
		r.Header.Set("Origin", "https://"+a.host)
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("X-Herdr-Mobile", "1")
		r.RemoteAddr = "192.168.1.2:33445"
		return r
	}
	check := func(r *http.Request, status int) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		a.ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("%s returned %d, expected %d", r.URL, w.Code, status)
		}
		return w
	}
	bad := request("/api/state")
	bad.Header.Set("Origin", "https://elsewhere.invalid")
	check(bad, 403)
	bad = request("/api/input")
	bad.RemoteAddr = "192.168.2.1:443"
	check(bad, 403)
	bad = request("/api/state")
	bad.Host = "other.invalid"
	check(bad, 403)
	check(request("/api/launch"), 404)
	check(request("/api/input"), 400)
	create := func(kind string) *http.Request {
		r := request("/api/input")
		r.Body = httptest.NewRequest("POST", "/", strings.NewReader(`{"action":"create","kind":"`+kind+`"}`)).Body
		return r
	}
	check(create("custom"), 400)
	if calls != 0 {
		t.Fatal("unexpected upstream requests")
	}
	check(request("/api/state"), 401)
	check(create("shell"), 401)
	cookie := check(request("/api/session"), 200).Result().Cookies()[0]
	if !cookie.Secure || !cookie.HttpOnly || cookie.SameSite != http.SameSiteStrictMode {
		t.Fatal("unsafe cookie")
	}
	for _, kind := range []string{"shell", "claude"} {
		r := create(kind)
		r.AddCookie(cookie)
		check(r, 423)
	}
	for _, path := range []string{"/api/state", "/api/input", "/api/theme", "/cage-lan/translate"} {
		r := request(path)
		r.Body = http.NoBody
		r.AddCookie(cookie)
		r.AddCookie(&http.Cookie{Name: "other", Value: "secret"})
		if path == "/cage-lan/translate" {
			if !strings.Contains(check(r, 200).Body.String(), "expected") {
				t.Fatal("wrong translation")
			}
		} else {
			r.Body = httptest.NewRequest("POST", "/", strings.NewReader(`{"action":"send"}`)).Body
			check(r, 423)
		}
	}
}

func TestPrivatePrefix(t *testing.T) {
	for prefix, expected := range map[string]bool{"192.168.50.0/24": true, "172.16.0.0/12": true, "172.16.0.0/11": false, "0.0.0.0/0": false, "192.168.0.0/13": false, "10.0.0.0/8": true} {
		if privatePrefix(netip.MustParsePrefix(prefix)) != expected {
			t.Error(prefix)
		}
	}
}

func TestThemeReadOnly(t *testing.T) {
	if len(scenePaths) != 130 {
		t.Fatalf("expected 124 backgrounds and 6 foregrounds, got %d", len(scenePaths))
	}
	cage := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "GET" {
			t.Errorf("unexpected write %s", r.URL.Path)
		}
		switch r.URL.Path {
		case "/api/settings":
			return
		case "/api/appearance":
			w.Write([]byte(`{"mode":"dark","darkTheme":{"preset":"herdr-night","fonts":{"ui":"private"}}}`))
		case "/cage-lan/herdr-night-figure-v2.webp":
			w.Header().Set("Content-Type", "image/webp")
			w.Write([]byte("image"))
		default:
			t.Errorf("unexpected upstream path %s", r.URL.Path)
		}
	}))
	defer cage.Close()
	a := app{host: "192.168.1.5:17779", origin: cage.URL, client: cage.Client(), allowed: []netip.Prefix{netip.MustParsePrefix("192.168.1.0/24")}}
	for _, tc := range []struct {
		method, path string
		code         int
		part         string
	}{
		{"POST", "/api/theme", 200, "herdr-night"},
		{"POST", "/api/appearance", 404, ""},
		{"GET", "/cage-lan/herdr-night-figure-v2.webp", 200, "image"},
		{"GET", "/cage-lan/other.webp", 404, ""},
	} {
		r := httptest.NewRequest(tc.method, "https://"+a.host+tc.path, strings.NewReader(`{"mode":"light"}`))
		r.RemoteAddr = "192.168.1.2:3456"
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("Origin", "https://"+a.host)
		r.Header.Set("X-Herdr-Mobile", "1")
		w := httptest.NewRecorder()
		a.ServeHTTP(w, r)
		if w.Code != tc.code || !strings.Contains(w.Body.String(), tc.part) || strings.Contains(w.Body.String(), "private") {
			t.Errorf("unexpected theme response for %s", tc.path)
		}
	}
}
