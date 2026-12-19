let React, useAppearance, themeCatalog, applyThemePreset;

globalThis.cageThor = Object.freeze({
  presets: thorPresets,
  useSidebar: react => cageSidebar(react, react.createElement),
  setupGallery(react, appearance, catalog, applyPreset) {
    React = react;
    useAppearance = appearance;
    themeCatalog = catalog;
    applyThemePreset = applyPreset;
    return CageSceneGallery;
  },
  useDisplayTheme(react, account, theme, busy, catalog, applyPreset) {
    const scene = useCageRotation(react, account, theme, busy, catalog, applyPreset);
    return { ...scene, theme: useCageTerminalFont(react, scene.theme) };
  },
  applyTheme(root, theme, catalog) {
    root.dataset.cagePreset = theme.preset || "custom";
    cageThemeBrand(root, theme, catalog);
  },
  welcomePortrait: cageWelcomePortrait,
  sceneSpark: cageSceneSpark,
  attachTerminal(terminal, fitter, host, socket, id, replaying, refit) {
    const view = cageHerdrView(terminal, fitter, host, socket, id, replaying, refit);
    cageHerdrAgentTabs(terminal, host, socket, view);
    cageHerdrArtwork(host, socket);
    decorateHerdrRows(terminal, view, socket);
    return view;
  },
});

const rowPainters = new WeakMap();

// Decorate the xterm DOM renderer when available. Other renderers keep their
// normal paint, and spans that cross a style boundary are left untouched.
function decorateHerdrRows(terminal, view, socket) {
  const core = terminal._core;
  const renderer = core?._renderService?._renderer?.value;
  const factory = renderer?._rowFactory;
  if (!factory?.createRow || !core.unicodeService?.getStringCellWidth) return;
  rowPainters.get(factory)?.();
  const original = factory.createRow;
  function createRow(line, row, ...args) {
    const spans = original.call(this, line, row, ...args);
    if (!view.active) return spans;
    const buffer = renderer._bufferService.buffer;
    const columns = Math.min(line.length, terminal.cols);
    const element = renderer._rowElements[row - buffer.ydisp];
    element?.toggleAttribute("data-herdr-composer-rule", columns >= 10 &&
      line.getCodePoint(columns - 3) === 0x2500 && line.getCodePoint(columns - 9) === 0x2500 &&
      line.getFg(columns - 3) === 0x03888888);
    const sent = herdrSentRow(buffer.lines, row, columns);
    let column = 0;
    for (const span of spans) {
      const width = core.unicodeService.getStringCellWidth(span.textContent);
      const end = column + width;
      if (width && span.style.backgroundColor === "rgb(55, 55, 55)") {
        if (sent && column >= sent.start && end <= sent.end) span.setAttribute("data-herdr-sent-cell", "");
        if (/^ +$/.test(span.textContent) && isHerdrMessagePadding(line, column, columns)) {
          span.setAttribute("data-herdr-message-padding", "");
        }
      }
      column = end;
    }
    return spans;
  }
  factory.createRow = createRow;
  function dispose() {
    socket.removeEventListener("close", dispose);
    if (factory.createRow === createRow) factory.createRow = original;
    rowPainters.delete(factory);
  }
  rowPainters.set(factory, dispose);
  socket.addEventListener("close", dispose, { once: true });
}
