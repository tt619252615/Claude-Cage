package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

type webTranslator struct {
	backend    *url.URL
	configPath string
	client     *http.Client
	busy       sync.Mutex
}

func newWebTranslator(backend *url.URL, configPath string) *webTranslator {
	return &webTranslator{
		backend: backend, configPath: configPath,
		client: &http.Client{
			Timeout:   90 * time.Second,
			Transport: &http.Transport{Proxy: nil},
			CheckRedirect: func(*http.Request, []*http.Request) error {
				return http.ErrUseLastResponse
			},
		},
	}
}

func translationReply(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(value)
}

func translationError(w http.ResponseWriter, status int, message string) {
	translationReply(w, status, map[string]any{"ok": false, "error": message})
}

func safeDraft(text string) bool {
	for _, char := range text {
		if char < 32 && char != '\n' && char != '\r' && char != '\t' || char >= 127 && char < 160 {
			return false
		}
	}
	return true
}

func (t *webTranslator) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		w.Header().Set("Allow", "POST")
		translationError(w, http.StatusMethodNotAllowed, "请使用网页翻译按钮.")
		return
	}
	// Ask Cage to validate both the session cookie and the unlocked account.
	probeURL := *t.backend
	probeURL.Path = "/api/settings"
	probe, err := http.NewRequestWithContext(r.Context(), "GET", probeURL.String(), nil)
	if err != nil {
		translationError(w, http.StatusServiceUnavailable, "工作台连接暂不可用.")
		return
	}
	probe.Host = "localhost:17777"
	probe.Header.Set("Cookie", r.Header.Get("Cookie"))
	auth, err := t.client.Do(probe)
	if err != nil {
		translationError(w, http.StatusServiceUnavailable, "工作台连接暂不可用.")
		return
	}
	auth.Body.Close()
	if auth.StatusCode != http.StatusOK {
		status := http.StatusUnauthorized
		if auth.StatusCode == http.StatusLocked {
			status = http.StatusLocked
		}
		translationError(w, status, "请先登录并解锁 Cage 工作台.")
		return
	}
	var input struct {
		Text   string `json:"text"`
		Target string `json:"target"`
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64_000))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&input); err != nil {
		status := http.StatusBadRequest
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			status = http.StatusRequestEntityTooLarge
		}
		translationError(w, status, "草稿格式不正确或内容过长.")
		return
	}
	if decoder.Decode(new(any)) != io.EOF || input.Target != "en" || strings.TrimSpace(input.Text) == "" ||
		utf8.RuneCountInString(input.Text) > 8000 || !safeDraft(input.Text) {
		translationError(w, http.StatusBadRequest, "请输入不超过 8000 字的普通文本草稿.")
		return
	}
	if !t.busy.TryLock() {
		translationError(w, http.StatusTooManyRequests, "翻译服务正忙, 请稍后重试.")
		return
	}
	defer t.busy.Unlock()
	// This token belongs only to the local translation model, never to Claude.
	info, err := os.Lstat(t.configPath)
	if err != nil || !info.Mode().IsRegular() || info.Mode().Perm()&0077 != 0 || info.Size() > 16_000 {
		translationError(w, http.StatusServiceUnavailable, "本地翻译配置暂不可用.")
		return
	}
	data, err := os.ReadFile(t.configPath)
	var config struct {
		URL   string `json:"url"`
		Token string `json:"token"`
	}
	if err != nil || json.Unmarshal(data, &config) != nil || strings.TrimSuffix(config.URL, "/") != "http://127.0.0.1:18089" || config.Token == "" {
		translationError(w, http.StatusServiceUnavailable, "本地翻译配置暂不可用.")
		return
	}
	body, _ := json.Marshal(input)
	request, err := http.NewRequestWithContext(r.Context(), "POST", "http://127.0.0.1:18089/v1/translate", bytes.NewReader(body))
	if err != nil {
		translationError(w, http.StatusServiceUnavailable, "本地翻译请求未能创建.")
		return
	}
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Authorization", "Bearer "+config.Token)
	response, err := t.client.Do(request)
	if err != nil {
		translationError(w, http.StatusServiceUnavailable, "本地翻译暂未完成, 草稿仍保留在页面中.")
		return
	}
	defer response.Body.Close()
	if response.StatusCode == http.StatusTooManyRequests {
		translationError(w, http.StatusTooManyRequests, "翻译服务正忙, 请稍后重试.")
		return
	}
	var result struct {
		OK          bool   `json:"ok"`
		Translation string `json:"translation"`
	}
	data, err = io.ReadAll(io.LimitReader(response.Body, 200_001))
	if response.StatusCode != http.StatusOK || err != nil || len(data) > 200_000 || json.Unmarshal(data, &result) != nil ||
		!result.OK || strings.TrimSpace(result.Translation) == "" || !safeDraft(result.Translation) {
		translationError(w, http.StatusBadGateway, "本地翻译未成功, 请稍后重试. 草稿仍保留在页面中.")
		return
	}
	translationReply(w, http.StatusOK, map[string]any{"ok": true, "translation": result.Translation})
}
