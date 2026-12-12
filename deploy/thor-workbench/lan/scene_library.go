package main

import (
	"bytes"
	"embed"
	"encoding/json"
	"fmt"
	"regexp"
)

//go:embed scene-library.json
var sceneLibrary []byte

//go:embed gallery/*.webp
var sceneImages embed.FS

// The extra scenes share a palette recipe. Expand it once at startup instead
// of keeping a separate copy of the theme tokens, CSS and icons for each one.
type sceneSpec struct {
	Layered     bool   `json:"layered,omitempty"`
	Revision    int    `json:"revision,omitempty"`
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
	Companion   string `json:"companion,omitempty"`
	ArtStyle    string `json:"artStyle"`
	Tone        string `json:"tone"`
	Mark        string `json:"mark"`
	Face        [3]int `json:"face"`
	Accent      string `json:"accent"`
	Gold        string `json:"gold"`
	Base        string `json:"base"`
}

type rgb [3]int

func (s sceneSpec) artwork() string {
	if s.Layered {
		return s.ID + "-room-v2.webp"
	}
	version := s.Revision
	if version == 0 {
		version = 2
	}
	return fmt.Sprintf("%s-v%d.webp", s.ID, version)
}

func parseRGB(hex string) rgb {
	var c rgb
	if _, err := fmt.Sscanf(hex, "#%02x%02x%02x", &c[0], &c[1], &c[2]); err != nil {
		panic(err)
	}
	return c
}

func (c rgb) mix(to rgb, percent int) string {
	var out rgb
	for i, v := range c {
		out[i] = (v*(100-percent) + to[i]*percent + 50) / 100
	}
	return fmt.Sprintf("#%02x%02x%02x", out[0], out[1], out[2])
}

func (s sceneSpec) palette() map[string]any {
	base, accent := parseRGB(s.Base), parseRGB(s.Accent)
	tint := func(amount int) string { return base.mix(accent, amount) }
	white := rgb{255, 255, 255}
	ink := white.mix(accent, 14)
	strong := white.mix(parseRGB(s.Gold), 14)
	return map[string]any{
		"accent": s.Accent, "surface": s.Base, "ink": ink, "contrast": 60,
		"colors": map[string]string{
			"chrome": tint(6), "chromeDark": s.Base, "sidebar": tint(4), "sidebarInk": ink,
			"toolbar": tint(5), "toolbarInk": ink, "strong": strong, "muted": base.mix(parseRGB(ink), 72),
			"line": tint(26), "input": tint(9), "button": s.Accent, "buttonInk": s.Base,
			"accentInk": s.Base, "focus": s.Accent, "link": s.Accent, "hover": tint(12),
			"selected": tint(21), "selection": tint(33), "success": "#ace2b8", "warning": "#ffd591",
			"danger": "#ffaaa9", "inactive": tint(73),
		},
		"terminal": map[string]string{
			"background": s.Base, "foreground": ink, "cursor": s.Accent, "cursorAccent": s.Base,
			"selectionBackground": tint(33), "black": tint(4), "red": "#ffa39f", "green": "#ace2b8",
			"yellow": "#f1d69e", "blue": accent.mix(rgb{151, 196, 255}, 82), "magenta": accent.mix(rgb{255, 167, 221}, 78),
			"cyan": accent.mix(rgb{131, 234, 224}, 75), "white": ink, "brightBlack": tint(74), "brightRed": "#ffc1b3",
			"brightGreen": "#d5f7c5", "brightYellow": "#ffebaf", "brightBlue": "#bee4ff",
			"brightMagenta": "#ffcef1", "brightCyan": "#affff4", "brightWhite": strong,
		},
	}
}

var sceneIcons = make(map[string][]byte)

func init() {
	var specs []sceneSpec
	var presets []json.RawMessage
	if err := json.Unmarshal(sceneLibrary, &specs); err != nil {
		panic(err)
	}
	if err := json.Unmarshal(herdrPresets, &presets); err != nil {
		panic(err)
	}
	var css bytes.Buffer
	swatch := regexp.MustCompile(`#[0-9a-fA-F]{6}\b`)
	for _, s := range specs {
		item := struct {
			sceneSpec
			Group string         `json:"group"`
			Dark  map[string]any `json:"dark"`
		}{s, "阅读", s.palette()}
		encoded, err := json.Marshal(item)
		if err != nil {
			panic(err)
		}
		presets = append(presets, encoded)
		c := parseRGB(s.Base)
		fmt.Fprintf(&css, `
.scene-sheet [data-scene="%[1]s"],:root[data-cage-preset="%[1]s"] {
  --cage-highlight:%[2]s; --cage-gold:%[3]s; --cage-base:%[4]s;
  --herdr-art:url("/cage-lan/%[8]s"); --herdr-wash:%[5]d %[6]d %[7]d;
`, s.ID, s.Accent, s.Gold, s.Base, c[0], c[1], c[2], s.artwork())
		if s.Layered {
			fmt.Fprintf(&css, "  --herdr-figure:url(\"/cage-lan/%s-figure-v2.webp\");\n", s.ID)
		} else {
			css.WriteString("  --scene-position:right 22%;\n")
		}
		css.WriteString("}\n")
		icon, err := workbenchIcons.ReadFile(s.Mark + ".svg")
		if err != nil {
			panic(err)
		}
		primary := swatch.Find(icon)
		sceneIcons[s.ID+".svg"] = swatch.ReplaceAllFunc(icon, func(color []byte) []byte {
			if bytes.Equal(primary, color) {
				return []byte(s.Accent)
			}
			return []byte(s.Gold)
		})
	}
	herdrThemeCSS = append(herdrThemeCSS, css.Bytes()...)
	var err error
	herdrPresets, err = json.Marshal(presets)
	if err != nil {
		panic(err)
	}
}
