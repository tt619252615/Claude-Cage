package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

type translationTransport func(*http.Request) (*http.Response, error)

func (f translationTransport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func mockTranslationResponse(status int, body string) *http.Response {
	return &http.Response{StatusCode: status, Header: make(http.Header), Body: io.NopCloser(strings.NewReader(body))}
}

func testWebTranslator(t *testing.T, authStatus int, model func(*http.Request) *http.Response) *webTranslator {
	t.Helper()
	path := filepath.Join(t.TempDir(), "client.json")
	if err := os.WriteFile(path, []byte(`{"url":"http://127.0.0.1:18089","token":"test-local-translation-token"}`), 0600); err != nil {
		t.Fatal(err)
	}
	backend, _ := url.Parse("http://127.0.0.1:17777")
	translator := newWebTranslator(backend, path)
	translator.client.Transport = translationTransport(func(r *http.Request) (*http.Response, error) {
		if r.URL.Host == "127.0.0.1:17777" && r.URL.Path == "/api/settings" {
			if r.Host != "localhost:17777" || r.Header.Get("Cookie") != "cage_session_17777=test-session" {
				t.Error("Cage authentication probe changed")
			}
			return mockTranslationResponse(authStatus, "{}"), nil
		}
		if r.URL.String() != "http://127.0.0.1:18089/v1/translate" || r.Method != "POST" {
			t.Fatalf("unexpected destination: %s", r.URL)
		}
		if r.Header.Get("Authorization") != "Bearer test-local-translation-token" || r.Header.Get("Cookie") != "" {
			t.Error("local model credentials or Cage cookie isolation failed")
		}
		return model(r), nil
	})
	return translator
}

func webTranslationRequest(body string) *http.Request {
	r := httptest.NewRequest("POST", "https://"+testConfig.Listen+webTranslationPath, strings.NewReader(body))
	r.Header.Set("Cookie", "cage_session_17777=test-session")
	r.Header.Set("Content-Type", "application/json")
	return r
}

func TestWebTranslationUsesCageAuthentication(t *testing.T) {
	for _, status := range []int{http.StatusUnauthorized, http.StatusLocked} {
		translator := testWebTranslator(t, status, func(*http.Request) *http.Response {
			t.Fatal("unauthenticated request reached the model")
			return nil
		})
		w := httptest.NewRecorder()
		translator.ServeHTTP(w, webTranslationRequest(`{"text":"请检查","target":"en"}`))
		if w.Code != status {
			t.Fatalf("status = %d, expected %d", w.Code, status)
		}
	}
}

func TestWebTranslationPreservesDraftAndHidesCredentials(t *testing.T) {
	translator := testWebTranslator(t, 200, func(r *http.Request) *http.Response {
		var body map[string]string
		json.NewDecoder(r.Body).Decode(&body)
		if body["text"] != "检查 flake.nix, 不要修改文件." || body["target"] != "en" || len(body) != 2 {
			t.Error("draft or translation request was modified")
		}
		return mockTranslationResponse(200, `{"ok":true,"translation":"Inspect flake.nix. Do not modify files."}`)
	})
	w := httptest.NewRecorder()
	translator.ServeHTTP(w, webTranslationRequest(`{"text":"检查 flake.nix, 不要修改文件.","target":"en"}`))
	if w.Code != 200 || !strings.Contains(w.Body.String(), "Do not modify files.") {
		t.Fatalf("translation was not returned: status %d", w.Code)
	}
	if strings.Contains(w.Body.String(), "test-local-translation-token") || strings.Contains(w.Body.String(), "test-session") {
		t.Error("credentials reached the browser response")
	}
}

func TestWebTranslationRejectsInvalidDrafts(t *testing.T) {
	for _, body := range []string{
		`{"text":"","target":"en"}`,
		`{"text":"hello","target":"zh"}`,
		`{"text":"hello","target":"en","url":"https://other.example"}`,
		`{"text":"hello\u001b[201~","target":"en"}`,
		`{"text":"hello","target":"en"} {}`,
		fmt.Sprintf(`{"text":%q,"target":"en"}`, strings.Repeat("中", 8001)),
		strings.Repeat(" ", 64_001),
	} {
		translator := testWebTranslator(t, 200, func(*http.Request) *http.Response {
			t.Fatal("invalid draft reached the model")
			return nil
		})
		w := httptest.NewRecorder()
		translator.ServeHTTP(w, webTranslationRequest(body))
		if w.Code != 400 && w.Code != 413 {
			t.Errorf("invalid input received status %d", w.Code)
		}
	}
}

func TestWebTranslationRejectsUnsafeModelOutput(t *testing.T) {
	for _, body := range []string{`{"ok":false,"error":"private model detail"}`, `{"ok":true,"translation":""}`, `{"ok":true,"translation":"hello\u001b[201~"}`} {
		translator := testWebTranslator(t, 200, func(*http.Request) *http.Response { return mockTranslationResponse(200, body) })
		w := httptest.NewRecorder()
		translator.ServeHTTP(w, webTranslationRequest(`{"text":"请检查","target":"en"}`))
		if w.Code != 502 || strings.Contains(w.Body.String(), "private model detail") {
			t.Error("unsafe model response was exposed")
		}
	}
}

func TestWebTranslationCannotRedirectModelCredentials(t *testing.T) {
	translator := testWebTranslator(t, 200, func(*http.Request) *http.Response {
		response := mockTranslationResponse(302, "")
		response.Header.Set("Location", "https://other.example/")
		return response
	})
	w := httptest.NewRecorder()
	translator.ServeHTTP(w, webTranslationRequest(`{"text":"请检查","target":"en"}`))
	if w.Code != 502 {
		t.Fatalf("redirect should be refused, got %d", w.Code)
	}
}

func TestWebTranslationSerializesModelWork(t *testing.T) {
	started, release, done := make(chan struct{}), make(chan struct{}), make(chan struct{})
	translator := testWebTranslator(t, 200, func(*http.Request) *http.Response {
		close(started)
		<-release
		return mockTranslationResponse(200, `{"ok":true,"translation":"Inspect the file."}`)
	})
	go func() {
		defer close(done)
		translator.ServeHTTP(httptest.NewRecorder(), webTranslationRequest(`{"text":"请检查","target":"en"}`))
	}()
	<-started
	w := httptest.NewRecorder()
	translator.ServeHTTP(w, webTranslationRequest(`{"text":"另一个草稿","target":"en"}`))
	close(release)
	<-done
	if w.Code != 429 {
		t.Fatalf("concurrent model request received %d", w.Code)
	}
}
