package main

import _ "embed"

const thorScriptPath = "/cage-lan/thor-workbench.js"

//go:embed terminal-font.js
var terminalFontJS string

//go:embed theme-brand.js
var themeBrandJS string

//go:embed scene-rotation.js
var sceneRotationJS string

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

//go:embed herdr-presets.json
var herdrPresets []byte

//go:embed herdr-layout.js
var herdrLayoutJS string

//go:embed herdr-agent-tabs.js
var herdrAgentTabsJS string

//go:embed herdr-artwork.js
var herdrArtworkJS string

//go:embed sidebar.js
var sidebarJS string

//go:embed herdr-message-padding.js
var herdrMessagePaddingJS string

//go:embed herdr-sent-row.js
var herdrSentRowJS string

//go:embed thor-workbench.js
var thorWorkbenchJS string

var thorScript = []byte("\"use strict\";\n(() => {\n" +
	sceneRigsJS + "\n" + sceneExpressionsJS + "\n" + livePortraitJS + "\n" +
	sceneEffectsJS + "\n" + sceneGalleryJS + "\n" + sceneRotationJS + "\n" +
	terminalFontJS + "\n" + themeBrandJS + "\n" + herdrLayoutJS + "\n" +
	herdrAgentTabsJS + "\n" + herdrArtworkJS + "\n" + sidebarJS + "\n" +
	herdrMessagePaddingJS + "\n" + herdrSentRowJS + "\nconst thorPresets = " + string(herdrPresets) + ";\n" + thorWorkbenchJS +
	"\n})();")
