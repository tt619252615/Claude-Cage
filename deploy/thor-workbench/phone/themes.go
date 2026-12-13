package main

import (
	"encoding/json"
	"io"
	"net/http"
)

// Only proxy artwork named in the embedded catalogue. No caller-supplied path
// reaches the desktop application.
var scenePaths = func() map[string]bool {
	data, _ := files.ReadFile("web/themes.json")
	var items []struct{ Art, Figure string }
	if err := json.Unmarshal(data, &items); err != nil {
		panic(err)
	}
	paths := make(map[string]bool)
	for _, item := range items {
		for _, name := range []string{item.Art, item.Figure} {
			if name != "" {
				paths["/cage-lan/"+name] = true
			}
		}
	}
	return paths
}()

func (a *app) artwork(w http.ResponseWriter, r *http.Request) {
	res, err := a.cage(r, r.URL.Path, nil)
	if err != nil {
		http.Error(w, "Unavailable", 502)
		return
	}
	defer res.Body.Close()
	if res.StatusCode != 200 || res.Header.Get("Content-Type") != "image/webp" {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "image/webp")
	w.Header().Set("Cache-Control", "private, max-age=86400")
	io.Copy(w, io.LimitReader(res.Body, 4<<20))
}

func (a *app) appearance(w http.ResponseWriter, r *http.Request) {
	res, err := a.cage(r, "/api/appearance", nil)
	if err != nil {
		http.Error(w, "Unavailable", 502)
		return
	}
	defer res.Body.Close()
	var prefs struct {
		Mode                  string
		LightTheme, DarkTheme struct{ Preset string }
	}
	if res.StatusCode != 200 || json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(&prefs) != nil {
		http.Error(w, "Unavailable", 502)
		return
	}
	json.NewEncoder(w).Encode(map[string]string{"mode": prefs.Mode, "dark": prefs.DarkTheme.Preset, "light": prefs.LightTheme.Preset})
}
