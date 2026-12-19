package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestHerdrPresetsAndArtwork(t *testing.T) {
	var presets []struct {
		ID   string
		Dark struct {
			Surface  string
			Terminal map[string]string
		}
	}
	wallpapers := map[string]string{
		"herdr-gpt-fern":        "herdr-gpt-fern-v2",
		"herdr-grok-neon":       "herdr-grok-neon-v2",
		"herdr-gemini-harp":     "herdr-gemini-harp-v2",
		"herdr-deepseek-ice":    "herdr-deepseek-ice-v2",
		"herdr-qwen-bamboo":     "herdr-qwen-bamboo-v2",
		"herdr-gpt-rail":        "herdr-gpt-rail-v2",
		"herdr-grok-eclipse":    "herdr-grok-eclipse-v2",
		"herdr-gemini-carnival": "herdr-gemini-carnival-v2",
		"herdr-deepseek-jelly":  "herdr-deepseek-jelly-v2",
		"herdr-qwen-festival":   "herdr-qwen-festival-v2",
		"herdr-blossom":         "herdr-blossom-v2",
		"herdr-tide":            "herdr-tide-v2",
		"herdr-maple":           "herdr-maple-v2",
		"herdr-aria":            "herdr-aria-v2",
		"herdr-snow":            "herdr-snow-v2",
		"herdr-lotus":           "herdr-lotus-v2",
		"herdr-sea":             "herdr-sea-v2",
		"herdr-gpt":             "herdr-gpt-v2",
		"herdr-grok":            "herdr-grok-v2",
		"herdr-gemini":          "herdr-gemini-v2",
		"herdr-deepseek":        "herdr-deepseek-v2",
		"herdr-qwen":            "herdr-qwen-v2",
		"herdr-rain":            "herdr-rain-refined-v2", "herdr-rain-original": "herdr-rain", "herdr-amber": "herdr-amber",
		"herdr-window": "herdr-window-room-v2", "herdr-night": "herdr-night-room-v2",
	}
	originalCount := len(wallpapers)
	var library []sceneSpec
	if err := json.Unmarshal(sceneLibrary, &library); err != nil {
		t.Fatal(err)
	}
	for _, scene := range library {
		wallpapers[scene.ID] = strings.TrimSuffix(scene.artwork(), ".webp")
	}
	if err := json.Unmarshal(herdrPresets, &presets); err != nil || len(presets) != len(wallpapers) {
		t.Fatalf("invalid Herdr presets: %v", err)
	}
	h := testHandler(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		t.Errorf("unexpected upstream request for %s", r.URL.Path)
	}))
	for _, p := range presets {
		if p.Dark.Surface != p.Dark.Terminal["background"] || len(p.Dark.Terminal) != 21 {
			t.Errorf("%s does not define a complete terminal palette", p.ID)
		}
		name, found := wallpapers[p.ID]
		if !found {
			t.Fatalf("unknown or duplicate preset %s", p.ID)
		}
		delete(wallpapers, p.ID)
		path := "/cage-lan/" + name + ".webp"
		if !bytes.Contains(herdrThemeCSS, []byte(path)) {
			t.Errorf("missing wallpaper rule for %s", p.ID)
		}
	}
	names, err := herdrImages.ReadDir(".")
	if err != nil || len(names) != originalCount+6 {
		t.Fatalf("missing embedded artwork files: %v", err)
	}
	for _, name := range names {
		path := "/cage-lan/" + name.Name()
		if !bytes.Contains(herdrThemeCSS, []byte(path)) {
			t.Errorf("unused artwork %s", path)
		}
		r := httptest.NewRequest("GET", "https://"+testConfig.Listen+path, nil)
		r.RemoteAddr = "192.168.50.25:50000"
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		b := w.Body.Bytes()
		if w.Code != 200 || w.Header().Get("Content-Type") != "image/webp" || len(b) < 12 || string(b[8:12]) != "WEBP" {
			t.Errorf("invalid wallpaper response for %s", path)
		}
	}
}

func TestThorRuntimeServedBeforeWorkbench(t *testing.T) {
	h := testHandler(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html")
		_, _ = w.Write([]byte(`<head><script type="module" src="/assets/main-new.js"></script></head>`))
	}))
	request := func(path string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("GET", "https://"+testConfig.Listen+path, nil)
		r.RemoteAddr = "192.168.50.25:50000"
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	html := request("/")
	hook, module := strings.Index(html.Body.String(), thorScriptPath), strings.Index(html.Body.String(), "main-new.js")
	if html.Code != 200 || hook < 0 || hook >= module {
		t.Fatal("Thor runtime must load before the workbench module")
	}
	js := request(thorScriptPath)
	if js.Code != 200 || !strings.HasPrefix(js.Header().Get("Content-Type"), "text/javascript") ||
		!bytes.Contains(js.Body.Bytes(), []byte("globalThis.cageThor")) ||
		!bytes.Contains(js.Body.Bytes(), []byte(`"id": "herdr-window"`)) {
		t.Fatal("Thor runtime is missing its hooks or appearance catalog")
	}
}

func TestThemeIconsServedLocally(t *testing.T) {
	h := testHandler(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		t.Fatalf("unexpected upstream request for %s", r.URL.Path)
	}))
	icons, err := workbenchIcons.ReadDir(".")
	if err != nil || len(icons) == 0 {
		t.Fatalf("missing workbench icons: %v", err)
	}
	for _, icon := range icons {
		name := icon.Name()
		r := httptest.NewRequest("GET", "https://"+testConfig.Listen+"/cage-lan/"+name, nil)
		r.RemoteAddr = "192.168.50.25:50000"
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != http.StatusOK || w.Header().Get("Content-Type") != "image/svg+xml" || !strings.HasPrefix(w.Body.String(), "<svg") {
			t.Errorf("invalid SVG for %s", name)
		}
	}
}

func TestTerminalFontAssets(t *testing.T) {
	h := testHandler(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		t.Fatalf("unexpected font request to backend")
	}))
	for _, asset := range []struct{ file, mime, prefix string }{
		{"CascadiaMono-2407.24.woff2", "font/woff2", "wOF2"},
		{"CascadiaMono-LICENSE.txt", "text/plain", "Copyright"},
	} {
		path := "/cage-lan/" + asset.file
		if !bytes.Contains(herdrThemeCSS, []byte(path)) {
			t.Errorf("missing CSS reference to %s", path)
		}
		req := httptest.NewRequest("GET", "https://"+testConfig.Listen+path, nil)
		req.RemoteAddr = "192.168.50.25:50000"
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code != 200 || !strings.HasPrefix(w.Header().Get("Content-Type"), asset.mime) || !bytes.HasPrefix(w.Body.Bytes(), []byte(asset.prefix)) {
			t.Errorf("invalid response for %s", path)
		}
	}
}

func TestSceneLibraryAssets(t *testing.T) {
	h := testHandler(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		t.Errorf("unexpected upstream request for %s", r.URL.Path)
	}))
	var library []sceneSpec
	if err := json.Unmarshal(sceneLibrary, &library); err != nil {
		t.Fatal(err)
	}
	for _, item := range library {
		detail := "thumb-" + item.artwork()
		if item.Layered {
			detail = item.ID + "-figure-v2.webp"
		}
		for _, file := range []string{item.ID + ".svg", item.artwork(), detail} {
			req := httptest.NewRequest("GET", "https://"+testConfig.Listen+"/cage-lan/"+file, nil)
			req.RemoteAddr = "192.168.50.25:50000"
			rec := httptest.NewRecorder()
			h.ServeHTTP(rec, req)
			data := rec.Body.Bytes()
			if strings.HasSuffix(file, ".svg") {
				if rec.Code != 200 || !bytes.HasPrefix(data, []byte("<svg")) || !bytes.Contains(data, []byte(item.Accent)) {
					t.Errorf("bad icon %s", file)
				}
				continue
			}
			if rec.Code != 200 || len(data) < 12 || string(data[8:12]) != "WEBP" || !strings.Contains(rec.Header().Get("Cache-Control"), "immutable") {
				t.Errorf("bad wallpaper %s", file)
			}
		}
	}
}
