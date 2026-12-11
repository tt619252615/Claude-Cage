package main

import (
	"bytes"
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
)

func TestHerdrViewPersistsAndRejectsStaleRelease(t *testing.T) {
	path := filepath.Join(t.TempDir(), "views.json")
	id := "5de2d1bbc20e6a32"
	first := herdrView{TTY: 6, Token: "11111111-2222-3333-4444-555555555555"}
	next := herdrView{TTY: 6, Token: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"}
	h := newHerdrViews(path, nil)
	for _, view := range []herdrView{first, next} {
		if err := h.update(id, view, false); err != nil {
			t.Fatal(err)
		}
	}
	h = newHerdrViews(path, nil)
	if err := h.update(id, first, true); err != nil {
		t.Fatal(err)
	}
	if got, ok := h.get(id); !ok || got != next {
		t.Fatalf("stale release removed a newer view: %v %t", got, ok)
	}
	h.decorate(&http.Response{StatusCode: http.StatusOK, Request: httptest.NewRequest(http.MethodDelete, "/api/terminals/"+id, nil)})
	h = newHerdrViews(path, nil)
	if _, ok := h.get(id); ok {
		t.Fatal("deleted terminal is still registered")
	}
}

type terminalTestStream struct{ bytes.Buffer }

func (*terminalTestStream) Close() error { return nil }

func TestHerdrTerminalMetadataPrecedesUnchangedUpstreamFrame(t *testing.T) {
	body := new(terminalTestStream)
	upstream := []byte{0x82, 2, 1, 2}
	body.Write(upstream)
	r := &http.Response{StatusCode: http.StatusSwitchingProtocols, Body: body, Request: httptest.NewRequest(http.MethodGet, "/api/terminals/0123456789abcdef/stream", nil)}
	newHerdrViews("", nil).decorate(r)
	data, err := io.ReadAll(r.Body)
	if err != nil {
		t.Fatal(err)
	}
	if len(data) < 2 {
		t.Fatalf("missing websocket metadata: %x", data)
	}
	size := int(data[1])
	if data[0] != 0x81 || len(data) < 2+size || string(data[2:2+size]) != `{"type":"cage-herdr-view","active":false,"viewer":1,"cols":0,"rows":0}` || !bytes.Equal(upstream, data[2+size:]) {
		t.Fatalf("unexpected websocket data: %x", data)
	}
}

func TestHerdrSecondViewerKeepsCurrentDimensions(t *testing.T) {
	h := newHerdrViews("", nil)
	id := "0123456789abcdef"
	layout := h.layout(id)
	layout.grid = herdrGrid{Cols: 150, Rows: 50}
	layout.viewers[1] = true
	layout.viewers[2] = false
	rec := httptest.NewRecorder()
	h.resize(rec, context.Background(), id, 2, true, herdrGrid{Cols: 80, Rows: 30})
	if rec.Code != http.StatusOK || rec.Body.String() != "{\"cols\":150,\"rows\":50}\n" {
		t.Fatalf("resized a shared terminal: HTTP %d, %s", rec.Code, rec.Body.String())
	}
}
