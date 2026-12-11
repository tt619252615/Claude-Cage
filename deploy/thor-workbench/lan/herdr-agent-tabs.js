function cageHerdrAgentTabs(terminal, host, socket, view) {
  const prefix = "cage-herdr-tabs;";
  const markers = { working: "▶", blocked: "!", done: "✓", idle: "" };
  const programs = new Set(["claude", "codex", "agent", "shell"]);
  let frame;
  let layer;
  let tabs = new Map();
  let pending = null;

  function clear() {
    layer?.remove();
    layer = undefined;
    tabs.clear();
  }

  function paint() {
    pending = null;
    const active = terminal.buffer.active;
    if (host.cageHerdrView !== view || !view.active || !frame || active.type !== "alternate"
        || frame[0][0] !== terminal.cols || frame[0][1] !== terminal.rows) {
      clear();
      return;
    }
    const screen = terminal.element?.querySelector(".xterm-screen");
    if (!screen || !frame[1].length) {
      clear();
      return;
    }
    if (layer?.parentNode !== screen) {
      clear();
      layer = document.createElement("div");
      layer.className = "cage-herdr-agent-tabs";
      layer.setAttribute("aria-hidden", "true");
      screen.append(layer);
    }
    const visible = new Set();
    for (const [col, row, program, status] of frame[1]) {
      const line = active.getLine(active.viewportY + row);
      const cell = line?.getCell(col);
      const next = line?.getCell(col + 1);
      if (!cell || !next || cell.getChars().trim() !== markers[status] || next.getChars().trim()) continue;
      const key = row * terminal.cols + col;
      visible.add(key);
      let tile = tabs.get(key);
      if (!tile) {
        tile = document.createElement("span");
        tile.className = "cage-herdr-agent-tab";
        const icon = document.createElement("span");
        icon.className = "cage-herdr-agent-mark";
        tile.append(icon);
        layer.append(tile);
        tabs.set(key, tile);
      }
      if (tile.dataset.program !== program) tile.dataset.program = program;
      if (tile.dataset.status !== status) tile.dataset.status = status;
      const background = cell.isBgRGB()
        ? "#" + cell.getBgColor().toString(16).padStart(6, "0")
        : terminal.options.theme?.background;
      tile.style.backgroundColor = background || "";
      tile.style.left = col * 100 / terminal.cols + "%";
      tile.style.top = row * 100 / terminal.rows + "%";
      tile.style.width = 200 / terminal.cols + "%";
      tile.style.height = 100 / terminal.rows + "%";
    }
    for (const [key, tile] of tabs) {
      if (visible.has(key)) continue;
      tile.remove();
      tabs.delete(key);
    }
  }

  function schedule() {
    if (pending === null) pending = requestAnimationFrame(paint);
  }

  const osc = terminal.parser.registerOscHandler(777, data => {
    if (!data.startsWith(prefix)) return false;
    try {
      if (data.length > 16000) return true;
      const value = JSON.parse(data.slice(prefix.length));
      if (!Array.isArray(value) || value.length !== 2 || !Array.isArray(value[0])
          || value[0].length !== 2 || !Array.isArray(value[1])) return true;
      const [cols, rows] = value[0];
      const inRange = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
      if (!inRange(cols, 2, 599) || !inRange(rows, 2, 399) || value[1].length > cols / 2
          || !value[1].every(icon => Array.isArray(icon) && icon.length === 4
            && inRange(icon[0], 0, cols - 2) && inRange(icon[1], 0, rows - 1)
            && programs.has(icon[2]) && Object.hasOwn(markers, icon[3]))) return true;
      frame = value;
      schedule();
    } catch {
      // Malformed display metadata never changes terminal state.
    }
    return true;
  });
  const render = terminal.onRender(({ start, end }) => {
    if (frame && (!view.active || frame[1].some(([, row]) => row >= start && row <= end))) schedule();
  });
  const resize = terminal.onResize(schedule);
  const buffer = terminal.buffer.onBufferChange(schedule);
  const observer = new MutationObserver(schedule);
  observer.observe(host, { attributes: true, attributeFilter: ["data-cage-herdr"] });
  socket.addEventListener("close", () => {
    if (pending !== null) cancelAnimationFrame(pending);
    observer.disconnect();
    osc.dispose();
    resize.dispose();
    render.dispose();
    buffer.dispose();
    clear();
  }, { once: true });
}
