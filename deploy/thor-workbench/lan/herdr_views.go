package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

type herdrView struct {
	TTY   int    `json:"tty"`
	Token string `json:"token"`
}

type herdrViews struct {
	mu         sync.Mutex
	path       string
	views      map[string]herdrView
	layouts    sync.Map
	nextViewer atomic.Uint64
}

type herdrGrid struct {
	Cols int `json:"cols"`
	Rows int `json:"rows"`
}

func (g herdrGrid) valid() bool {
	return g.Cols > 1 && g.Cols < 600 && g.Rows > 1 && g.Rows < 400
}

type herdrLayout struct {
	mu      sync.Mutex
	grid    herdrGrid
	viewers map[uint64]bool
}

func (h *herdrViews) layout(id string) *herdrLayout {
	if value, ok := h.layouts.Load(id); ok {
		return value.(*herdrLayout)
	}
	value, _ := h.layouts.LoadOrStore(id, &herdrLayout{viewers: make(map[uint64]bool)})
	return value.(*herdrLayout)
}

var herdrTerminalID = regexp.MustCompile(`^[0-9a-f]{16}$`)
var herdrViewToken = regexp.MustCompile(`^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`)

func newHerdrViews(path string, initial map[string]int) *herdrViews {
	h := &herdrViews{path: path, views: make(map[string]herdrView)}
	if path != "" {
		if data, err := os.ReadFile(path); err == nil {
			var saved map[string]herdrView
			if json.Unmarshal(data, &saved) == nil && saved != nil {
				h.views = saved
			}
		}
	}
	for id, tty := range initial {
		if _, found := h.views[id]; !found {
			h.views[id] = herdrView{TTY: tty}
		}
	}
	return h
}

func (h *herdrViews) get(id string) (herdrView, bool) {
	h.mu.Lock()
	defer h.mu.Unlock()
	view, found := h.views[id]
	return view, found
}

func (h *herdrViews) update(id string, view herdrView, remove bool) error {
	h.mu.Lock()
	defer h.mu.Unlock()
	prior, existed := h.views[id]
	if remove {
		if !existed || prior != view {
			return nil
		}
		delete(h.views, id)
	} else {
		if existed && prior == view {
			return nil
		}
		h.views[id] = view
	}
	if h.path == "" {
		return nil
	}
	err := h.save()
	if err != nil {
		if existed {
			h.views[id] = prior
		} else {
			delete(h.views, id)
		}
	}
	return err
}

func (h *herdrViews) save() error {
	file, err := os.CreateTemp(filepath.Dir(h.path), ".herdr-views-*")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	err = json.NewEncoder(file).Encode(h.views)
	closeErr := file.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(file.Name(), h.path)
}

func (v herdrView) guest(ctx context.Context, redraw bool) error {
	return v.guestLayout(ctx, redraw, herdrGrid{})
}

func (v herdrView) guestLayout(ctx context.Context, redraw bool, grid herdrGrid) error {
	if v.TTY < 0 || v.TTY > 4095 || (v.Token != "" && !herdrViewToken.MatchString(v.Token)) {
		return fmt.Errorf("invalid Herdr terminal identity")
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return err
	}
	processFilter := `$4=="herdr"`
	if v.Token != "" {
		// Earlier patched clients had a different basename. The view token still must match.
		processFilter = `($4=="herdr" || $4=="herdr-tab-statu")`
	}
	command := fmt.Sprintf(`for pid in $(/usr/bin/ps -t pts/%d -o pid=,pgid=,tpgid=,comm= | /usr/bin/awk '$2==$3 && %s {print $1}'); do`, v.TTY, processFilter)
	if v.Token != "" {
		command += fmt.Sprintf(` /usr/bin/grep -zFxq 'CAGE_HERDR_VIEW_ID=%s' "/proc/$pid/environ" || continue;`, v.Token)
	}
	if grid.valid() {
		command += fmt.Sprintf(` /usr/bin/stty -F /dev/pts/%d cols %d rows %d || continue;`, v.TTY, grid.Cols, grid.Rows)
	}
	if redraw {
		command += ` kill -WINCH "$pid" || continue;`
	}
	command += ` exit 0; done; exit 1`
	// The only interpolated arguments are a checked integer and UUID.
	return exec.CommandContext(ctx, "/run/current-system/sw/bin/ssh", "-T", "-o", "BatchMode=yes", "-o", "ConnectTimeout=2", "-F",
		filepath.Join(home, ".claude-cage/state/container/environment/ssh.config"), "cage-container", command).Run()
}

func terminalStreamID(path string) string {
	id, ok := strings.CutPrefix(path, "/api/terminals/")
	if !ok {
		return ""
	}
	id, ok = strings.CutSuffix(id, "/stream")
	if !ok || !herdrTerminalID.MatchString(id) {
		return ""
	}
	return id
}

type prefixedTerminalStream struct {
	io.ReadWriteCloser
	reader  io.Reader
	onClose func()
}

func (s prefixedTerminalStream) Close() error {
	s.onClose()
	return s.ReadWriteCloser.Close()
}

func (s prefixedTerminalStream) Read(buffer []byte) (int, error) {
	return s.reader.Read(buffer)
}

func (h *herdrViews) decorate(r *http.Response) {
	if r.Request.Method == http.MethodDelete && r.StatusCode >= 200 && r.StatusCode < 300 {
		id, found := strings.CutPrefix(r.Request.URL.Path, "/api/terminals/")
		if found && herdrTerminalID.MatchString(id) {
			if view, tracked := h.get(id); tracked {
				_ = h.update(id, view, true)
			}
			h.layouts.Delete(id)
		}
		return
	}
	id := terminalStreamID(r.Request.URL.Path)
	if id == "" || r.StatusCode != http.StatusSwitchingProtocols {
		return
	}
	stream, ok := r.Body.(io.ReadWriteCloser)
	if !ok {
		return
	}
	view, active := h.get(id)
	if active {
		ctx, cancel := context.WithTimeout(r.Request.Context(), 2*time.Second)
		var exit *exec.ExitError
		err := view.guest(ctx, false)
		if errors.As(err, &exit) && exit.ExitCode() == 1 {
			active = false
			_ = h.update(id, view, true)
		}
		cancel()
	}
	layout := h.layout(id)
	viewer := h.nextViewer.Add(1)
	layout.mu.Lock()
	layout.viewers[viewer] = false
	grid := layout.grid
	layout.mu.Unlock()
	msg := fmt.Appendf(nil, `{"type":"cage-herdr-view","active":%t,"viewer":%d,"cols":%d,"rows":%d}`, active, viewer, grid.Cols, grid.Rows)
	// Prefix a small unmasked server-to-browser text frame before Cage's history.
	frame := append([]byte{0x81, byte(len(msg))}, msg...)
	r.Body = prefixedTerminalStream{stream, io.MultiReader(bytes.NewReader(frame), stream), func() {
		layout.mu.Lock()
		delete(layout.viewers, viewer)
		layout.mu.Unlock()
	}}
}

func (h *herdrViews) serve(w http.ResponseWriter, r *http.Request, backend *url.URL, transport http.RoundTripper, id string) {
	if !herdrTerminalID.MatchString(id) {
		http.NotFound(w, r)
		return
	}
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", "POST")
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()
	probeURL := *backend
	probeURL.Path = "/api/settings"
	probe, err := http.NewRequestWithContext(ctx, http.MethodGet, probeURL.String(), nil)
	if err != nil {
		http.Error(w, "Cage backend unavailable", http.StatusBadGateway)
		return
	}
	probe.Host = "localhost:17777"
	probe.Header.Set("Cookie", r.Header.Get("Cookie"))
	auth, err := transport.RoundTrip(probe)
	if err != nil {
		http.Error(w, "Cage backend unavailable", http.StatusBadGateway)
		return
	}
	auth.Body.Close()
	if auth.StatusCode != http.StatusOK {
		http.Error(w, "Cage session required", http.StatusUnauthorized)
		return
	}

	var change struct {
		Action string `json:"action"`
		herdrView
		herdrGrid
		Viewer  uint64 `json:"viewer"`
		Visible bool   `json:"visible"`
	}
	if r.ContentLength != 0 {
		decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 512))
		decoder.DisallowUnknownFields()
		if decoder.Decode(&change) != nil || decoder.Decode(new(any)) != io.EOF {
			http.Error(w, "Invalid Herdr request", http.StatusBadRequest)
			return
		}
		if change.Action == "layout" {
			h.resize(w, ctx, id, change.Viewer, change.Visible, change.herdrGrid)
			return
		}
		if change.TTY < 0 || change.TTY > 4095 || !herdrViewToken.MatchString(change.Token) ||
			(change.Action != "register" && change.Action != "release") {
			http.Error(w, "Invalid Herdr identity", http.StatusBadRequest)
			return
		}
		if change.Action == "register" && change.herdrView.guest(ctx, false) != nil {
			http.Error(w, "Herdr is not ready", http.StatusConflict)
			return
		}
		layout := h.layout(id)
		layout.mu.Lock()
		prior, existed := h.get(id)
		err := h.update(id, change.herdrView, change.Action == "release")
		if err == nil && ((!existed || prior != change.herdrView) && change.Action == "register" ||
			existed && prior == change.herdrView && change.Action == "release") {
			layout.grid = herdrGrid{}
		}
		if err == nil && existed && prior == change.herdrView && change.Action == "release" {
			for viewer := range layout.viewers {
				layout.viewers[viewer] = false
			}
		}
		layout.mu.Unlock()
		if err != nil {
			http.Error(w, "Cannot save Herdr identity", http.StatusInternalServerError)
			return
		}
	} else {
		view, ok := h.get(id)
		if !ok || view.guest(ctx, true) != nil {
			http.Error(w, "Herdr unavailable", http.StatusServiceUnavailable)
			return
		}
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *herdrViews) resize(w http.ResponseWriter, ctx context.Context, id string, viewer uint64, visible bool, proposed herdrGrid) {
	layout := h.layout(id)
	layout.mu.Lock()
	defer layout.mu.Unlock()
	if _, connected := layout.viewers[viewer]; !connected {
		http.Error(w, "Terminal viewer disconnected", http.StatusConflict)
		return
	}
	layout.viewers[viewer] = visible
	if !visible {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if !proposed.valid() {
		http.Error(w, "Invalid terminal dimensions", http.StatusBadRequest)
		return
	}
	visibleCount := 0
	for _, isVisible := range layout.viewers {
		if isVisible {
			visibleCount++
		}
	}
	// A second visible browser follows the existing PTY dimensions.
	if proposed != layout.grid && (visibleCount == 1 || !layout.grid.valid()) {
		view, ok := h.get(id)
		if !ok || view.guestLayout(ctx, false, proposed) != nil {
			http.Error(w, "Herdr unavailable", http.StatusServiceUnavailable)
			return
		}
		layout.grid = proposed
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(layout.grid)
}
