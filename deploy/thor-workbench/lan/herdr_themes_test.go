package main

import (
	"bytes"
	"encoding/json"
	"io"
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

func TestHerdrAppearanceHookRequiresKnownBundle(t *testing.T) {
	for _, presetHook := range []string{presetListStart, "", presetListStart + presetListStart} {
		raw := strings.Join([]string{terminalInputBinding, terminalHistoryBinding, terminalSocketBinding, presetHook, appearanceBinding}, "\n")
		r := &http.Response{StatusCode: 200, Header: http.Header{}, Body: io.NopCloser(strings.NewReader(raw)), Request: httptest.NewRequest("GET", terminalBundlePath, nil)}
		err := patchTerminalBundle(r)
		if presetHook != presetListStart {
			if err == nil {
				t.Fatal("accepted missing or ambiguous preset binding")
			}
			continue
		}
		if err != nil {
			t.Fatal(err)
		}
		body, err := io.ReadAll(r.Body)
		if err != nil || !bytes.Contains(body, []byte("function cageThemeBrand(")) || !bytes.Contains(body, []byte("e.dataset.cagePreset=v.preset")) || !bytes.Contains(body, []byte(`"id":"herdr-window"`)) || !bytes.Contains(body, []byte(`"id":"herdr-night"`)) || !bytes.Contains(body, []byte("function cageHerdrArtwork(")) {
			t.Fatal("bundle did not expose native appearance presets and artwork")
		}
	}
}

func TestMessagePaddingFallsBackToNativePaint(t *testing.T) {
	bindings := []string{terminalInputBinding, terminalHistoryBinding, terminalSocketBinding, presetListStart, appearanceBinding, nativeRowPaint}
	for _, count := range []int{0, 1, 2} {
		raw := strings.Join(bindings, "\n") + strings.Repeat(trueColorBackground, count)
		r := &http.Response{StatusCode: http.StatusOK, Header: http.Header{}, Body: io.NopCloser(strings.NewReader(raw)), Request: httptest.NewRequest("GET", terminalBundlePath, nil)}
		if err := patchTerminalBundle(r); err != nil {
			t.Fatal(err)
		}
		body, err := io.ReadAll(r.Body)
		if err != nil || bytes.Contains(body, []byte("data-herdr-message-padding")) != (count == 1) ||
			bytes.Count(body, []byte(trueColorBackground)) != count {
			t.Errorf("unexpected paint adapter for %d matching render hooks", count)
		}
	}
}

func TestSidebarPatchIsAtomic(t *testing.T) {
	anchors := []string{
		"let Ee=he(),[De,Oe]=(0,B.useState)({})",
		"className:`sidebar-scroll`,children:[",
		"className:`sidebar-section-actions`,children:[u&&",
		"d=u?s:s.slice(0,pb)",
		"!!s.length&&(0,V.jsx)(cb,{tabs:d",
		"s.length>pb&&(0,V.jsx)(`button`,{className:`project-session-toggle`",
	}
	body := strings.Join(anchors, "\n")
	patched := string(patchSidebar([]byte(body)))
	if !strings.Contains(patched, "cage-history-toggle") || !strings.Contains(patched, "cageSidebarView.projectRows") {
		t.Fatal("missing sidebar toggle or project filter")
	}
	for _, anchor := range anchors {
		for _, other := range []string{body + anchor, strings.Replace(body, anchor, "", 1)} {
			if string(patchSidebar([]byte(other))) != other {
				t.Fatalf("partial sidebar patch for absent or duplicate %q", anchor)
			}
		}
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

func TestTerminalFontPatchIsAtomic(t *testing.T) {
	anchors := []string{resolvedTheme, appearanceDeps, themeEdit, fontPlaceholder}
	body := strings.Join(anchors, "\n")
	patched := string(patchTerminalFont([]byte(body)))
	if !strings.Contains(patched, "function useCageTerminalFont(") || !strings.Contains(patched, "preset:e.fonts&&") || !strings.Contains(patched, "[t,_,a,v]") {
		t.Fatal("terminal font and appearance settings must change together")
	}
	for _, anchor := range anchors {
		for _, invalid := range []string{body + anchor, strings.Replace(body, anchor, "", 1)} {
			if string(patchTerminalFont([]byte(invalid))) != invalid {
				t.Fatalf("partial font patch for absent or duplicate %q", anchor)
			}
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

func TestSceneGalleryPatchIsAtomic(t *testing.T) {
	anchors := []string{
		"function Kn(e,t,n){let r=Hn[t]?.[n];",
		"className:`sidebar-top`,children:[",
		"className:`welcome`,children:",
	}
	raw := strings.Join(anchors, "\n")
	got := string(patchSceneGallery([]byte(raw)))
	for _, hook := range []string{"function CageSceneGallery(", "(0,V.jsx)(CageSceneGallery,{}),", "onClick:cageSceneSpark,", "ref:cageWelcomePortrait,", "function cageLivePortrait("} {
		if strings.Count(got, hook) != 1 {
			t.Errorf("expected one gallery hook %q", hook)
		}
	}
	for _, anchor := range anchors {
		for _, changed := range []string{strings.Replace(raw, anchor, "", 1), raw + anchor} {
			if string(patchSceneGallery([]byte(changed))) != changed {
				t.Errorf("applied partial gallery patch with unknown binding %q", anchor)
			}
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

func TestSceneRotationPatchIsAtomic(t *testing.T) {
	hooks := []string{"cy=()=>(0,B.useContext)(sy)", "function CageSceneGallery(", "v=(function useCageTerminalFont(", ")(B,t[_+`Theme`]);g.current=t,", "theme:v,variant:_,loading:s,saving:u,"}
	raw := strings.Join(hooks, "\n")
	got := string(patchSceneRotation([]byte(raw)))
	if !strings.Contains(got, "rotation:cageDisplay.rotation") || !strings.Contains(got, ")(B,cageDisplay.theme)") {
		t.Fatal("rotation not wired to provider")
	}
	for _, hook := range hooks {
		for _, s := range []string{raw + hook, strings.Replace(raw, hook, "", 1)} {
			if string(patchSceneRotation([]byte(s))) != s {
				t.Errorf("rotation patch modified unknown hook %q", hook)
			}
		}
	}
}
