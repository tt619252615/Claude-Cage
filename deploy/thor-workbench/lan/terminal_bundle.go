package main

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
)

// This xterm adapter matches Cage 0.1.8, build 9a35a1452cc8.
const terminalBundlePath = "/assets/main-DM5oVoQf.js"
const terminalInputBinding = "y.onData(e=>{n?re(e):g(()=>re(e)).catch(()=>{})});"
const terminalHistoryBinding = "N=!0,y.write(new Uint8Array(e.data),()=>{N=!1})"
const terminalSocketBinding = "D.binaryType=`arraybuffer`,h.current=D;"
const presetListStart = "Vn=[{id:`codex`"
const resolvedTheme = "v=t[_+`Theme`];g.current=t,"
const appearanceDeps = "[t,_,a]);let b=e=>"
const themeEdit = "l=e=>r({...t,preset:`custom`,...e}),u=Zn(t,e)"
const fontPlaceholder = "value:t.fonts.code,placeholder:`系统等宽字体`"
const appearanceBinding = "e.dataset.theme=_,e.dataset.translucent="
const trueColorBackground = "this._addStyle(h,`background-color:#${Hs((se>>>0).toString(16),`0`,6)}`);break;"
const nativeRowPaint = "if(!t||!l)break;t.replaceChildren(...this._rowFactory.createRow(l,e,"

//go:embed terminal-font.js
var terminalFontJS string

//go:embed theme-brand.js
var themeBrandJS string

//go:embed scene-rotation.js
var sceneRotationJS string

// Rotation only overrides the provider's displayed theme, before font selection.
// Unknown provider or account hooks keep the existing manual gallery.
func patchSceneRotation(body []byte) []byte {
	const account = "cy=()=>(0,B.useContext)(sy)"
	const font = "v=(function useCageTerminalFont("
	const provider = "theme:v,variant:_,loading:s,saving:u,"
	const source = ")(B,t[_+`Theme`]);g.current=t,"
	if bytes.Count(body, []byte(account)) != 1 || !bytes.Contains(body, []byte("function CageSceneGallery(")) {
		return body
	}
	return patchUniqueBindings(body, [][2]string{
		{"function CageSceneGallery(", sceneRotationJS + "\nfunction CageSceneGallery("},
		{font, "cageDisplay=useCageRotation(B,cy().account,t[_+`Theme`],s||u,Vn,Kn)," + font},
		{source, ")(B,cageDisplay.theme);g.current=t,"},
		{provider, "rotation:cageDisplay.rotation," + provider},
	})
}

//go:embed scene-rigs.js
var sceneRigsJS string

//go:embed scene-expressions.js
var sceneExpressionsJS string

//go:embed live-portrait.js
var livePortraitJS string

//go:embed scene-effects.js
var sceneEffectsJS string

//go:embed scene-gallery.js
var sceneGalleryJS string

// Cage 0.1.8 exposes the catalog (Vn), applyThemePreset (Kn) and useAppearance (ur)
// in the same scope. Keep the gallery out of unknown bundles.
func patchSceneGallery(body []byte) []byte {
	const catalog = "function Kn(e,t,n){let r=Hn[t]?.[n];"
	const heading = "className:`sidebar-top`,children:["
	const home = "className:`welcome`,children:"
	return patchUniqueBindings(body, [][2]string{
		{catalog, sceneRigsJS + "\n" + sceneExpressionsJS + "\n" + livePortraitJS + "\n" + sceneEffectsJS + "\n" + sceneGalleryJS + "\n" + catalog},
		{heading, heading + "(0,V.jsx)(CageSceneGallery,{}),"},
		{home, "className:`welcome`,onClick:cageSceneSpark,ref:cageWelcomePortrait,children:"},
	})
}

//go:embed sidebar.js
var sidebarJS string

// The sidebar hook is optional. Leave the entire component untouched on a bundle mismatch.
func patchSidebar(body []byte) []byte {
	changes := [][2]string{
		{"let Ee=he(),[De,Oe]=(0,B.useState)({})", "let cageSidebarView=(" + sidebarJS + ")(B,V.jsx),Ee=he(),[De,Oe]=(0,B.useState)({})"},
		{"className:`sidebar-scroll`,children:[", "className:`sidebar-scroll`,onKeyDown:cageSidebarView.navigateProjects,children:["},
		{"className:`sidebar-section-actions`,children:[u&&", "className:`sidebar-section-actions`,children:[cageSidebarView.toggle,u&&"},
		{"d=u?s:s.slice(0,pb)", "{visible:d,more:cageMore}=cageSidebarView.projectRows(s,u,pb)"},
		{"!!s.length&&(0,V.jsx)(cb,{tabs:d", "!!d.length&&(0,V.jsx)(cb,{tabs:d"},
		{"s.length>pb&&(0,V.jsx)(`button`,{className:`project-session-toggle`", "cageMore&&(0,V.jsx)(`button`,{className:`project-session-toggle`"},
	}
	return patchUniqueBindings(body, changes)
}

//go:embed herdr-presets.json
var herdrPresets []byte

//go:embed terminal-replies.js
var terminalRepliesJS string

//go:embed terminal-history.js
var terminalHistoryJS string

//go:embed herdr-layout.js
var herdrLayoutJS string

//go:embed herdr-agent-tabs.js
var herdrAgentTabsJS string

//go:embed herdr-message-padding.js
var herdrMessagePaddingJS string

//go:embed herdr-sent-row.js
var herdrSentRowJS string

//go:embed herdr-artwork.js
var herdrArtworkJS string

// Keep the native provider and settings intact on a bundle mismatch.
func patchTerminalFont(body []byte) []byte {
	changes := [][2]string{
		{resolvedTheme, "v=(" + terminalFontJS + ")(B,t[_+`Theme`]);g.current=t,"},
		// Refresh code previews when the font finishes loading.
		{appearanceDeps, "[t,_,a,v]);let b=e=>"},
		// A font edit should not discard the selected illustration.
		{themeEdit, "l=e=>r({...t,preset:e.fonts&&t.preset?.startsWith(`herdr-`)?t.preset:`custom`,...e}),u=Zn(t,e)"},
		{fontPlaceholder, "value:t.fonts.code,placeholder:t.preset?.startsWith(`herdr-`)?`Cascadia Mono (主题默认)`:`系统等宽字体`"},
	}
	return patchUniqueBindings(body, changes)
}

func patchUniqueBindings(body []byte, changes [][2]string) []byte {
	for _, change := range changes {
		if bytes.Count(body, []byte(change[0])) != 1 {
			return body
		}
	}
	for _, change := range changes {
		body = bytes.Replace(body, []byte(change[0]), []byte(change[1]), 1)
	}
	return body
}

func patchTerminalBundle(r *http.Response) error {
	if r.StatusCode != http.StatusOK || r.Request.Method != http.MethodGet {
		return nil
	}
	defer r.Body.Close()
	const maxBundle = 8 << 20
	body, err := io.ReadAll(io.LimitReader(r.Body, maxBundle+1))
	if err != nil {
		return err
	}
	if len(body) > maxBundle || bytes.Count(body, []byte(terminalInputBinding)) != 1 ||
		bytes.Count(body, []byte(terminalHistoryBinding)) != 1 || bytes.Count(body, []byte(terminalSocketBinding)) != 1 ||
		bytes.Count(body, []byte(presetListStart)) != 1 || bytes.Count(body, []byte(appearanceBinding)) != 1 {
		return fmt.Errorf("unexpected Cage terminal bundle")
	}
	body = patchSidebar(body)
	body = patchSceneGallery(body)
	body = patchTerminalFont(body)
	body = patchSceneRotation(body)
	var presets bytes.Buffer
	if err := json.Compact(&presets, herdrPresets); err != nil {
		return fmt.Errorf("invalid Herdr appearance presets: %w", err)
	}
	body = bytes.Replace(body, []byte(presetListStart), []byte("Vn=[..."+presets.String()+",{id:`codex`"), 1)
	body = bytes.Replace(body, []byte(appearanceBinding), []byte("e.dataset.cagePreset=v.preset,("+themeBrandJS+")(e,v,Vn),"+appearanceBinding), 1)
	// An unfamiliar renderer keeps its own paint. This cosmetic hook is optional.
	if bytes.Count(body, []byte(trueColorBackground)) == 1 && bytes.Count(body, []byte(nativeRowPaint)) == 1 {
		markPadding := "se===0x373737&&!N&&!te&&!re&&!P&&(" + herdrMessagePaddingJS +
			")(e,k,this._coreService._bufferService?.cols)&&h.setAttribute('data-herdr-message-padding',''),"
		markSent := "se===0x373737&&!N&&!te&&!re&&!P&&this.cageHerdrSent?.line===e&&k>=this.cageHerdrSent.start&&k<this.cageHerdrSent.end&&h.setAttribute('data-herdr-sent-cell',''),"
		body = bytes.Replace(body, []byte(trueColorBackground), []byte(markPadding+markSent+trueColorBackground), 1)
		// Claude's right-hand pane paints both composer rules with gray box-drawing cells.
		markRule := "let cageCols=Math.min(l.length,this._bufferService.cols);" +
			"t.toggleAttribute('data-herdr-composer-rule',cageCols>=10&&l.getCodePoint(cageCols-3)===0x2500&&" +
			"l.getCodePoint(cageCols-9)===0x2500&&l.getFg(cageCols-3)===0x03888888);"
		sentRow := "this._rowFactory.cageHerdrSent=(" + herdrSentRowJS + ")(n.lines,e,cageCols);"
		body = bytes.Replace(body, []byte(nativeRowPaint), []byte("if(!t||!l)break;"+markRule+sentRow+"t.replaceChildren(...this._rowFactory.createRow(l,e,"), 1)
	}
	// Keep Cage's existing paste and regular input paths for delivery.
	handler := "y.onData((" + terminalRepliesJS + ")(D,()=>N,e=>{n?re(e):g(()=>re(e)).catch(()=>{})}));"
	body = bytes.Replace(body, []byte(terminalInputBinding), []byte(handler), 1)
	setup := terminalSocketBinding + "let cageHerdr=(" + herdrLayoutJS + ")(y,b,d.current,D,e.id,()=>N,()=>M());" +
		"(" + herdrAgentTabsJS + ")(y,d.current,D,cageHerdr);" +
		"(" + herdrArtworkJS + ")(d.current,D);"
	body = bytes.Replace(body, []byte(terminalSocketBinding), []byte(setup), 1)
	history := "N=!0,(" + terminalHistoryJS + ")(y,e.data,()=>{N=!1,cageHerdr.historyFinished()},d.current,D,()=>T.current&&E.current,cageHerdr.active?cageHerdr.id:null)"
	body = bytes.Replace(body, []byte(terminalHistoryBinding), []byte(history), 1)
	r.Body = io.NopCloser(bytes.NewReader(body))
	r.ContentLength = int64(len(body))
	r.Header.Set("Content-Length", strconv.Itoa(len(body)))
	r.Header.Set("Cache-Control", "no-store")
	r.Header.Del("ETag")
	r.Header.Del("Last-Modified")
	return nil
}
