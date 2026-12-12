function cageHerdrAgentTabs(terminal, host, socket, view) {
  const prefix = "cage-herdr-tabs;";
  const markers = { working: "▶", blocked: "!", done: "✓", idle: "" };
  const programs = new Set(["claude", "codex", "agent", "shell"]);
  const chrome = new Map([[0x89b4fa, "active"], [0x313244, "tab"], [0x1e1e2e, "strip"], [0x181825, "strip"]]);
  let frame;
  let layer;
  let tabRow;
  let rail;
  let tabs = new Map();
  let pending = null;
  let signature = "";

  function publish() {
    const next = Array.from(tabs.values(), tile => tile.dataset.program + ":" + tile.dataset.status).join(",");
    if (signature === next) return;
    signature = next;
    document.dispatchEvent(new Event("cage-tab-activity"));
  }

  // Delegate the same click a user would make to xterm's mouse handler.
  // Never send a command or click outside the live tab strip.
  view.selectTab = tile => {
    if (pending !== null) {
      const status = tile.dataset.status;
      cancelAnimationFrame(pending);
      paint();
      if (tile.dataset.status !== status) return;
    }
    if (host.cageHerdrView !== view || !view.active || !tabRow ||
        terminal.buffer.active.type !== "alternate" || !layer?.contains(tile) ||
        terminal.modes.mouseTrackingMode === "none" || socket.readyState !== WebSocket.OPEN) return;
    const rect = tile.getBoundingClientRect();
    const row = tabRow.getBoundingClientRect();
    const clientX = rect.left + rect.width / 2, clientY = rect.top + rect.height / 2;
    const target = document.elementFromPoint(clientX, clientY);
    if (!rect.width || clientY < row.top || clientY >= row.bottom || !terminal.element.contains(target)) return;
    terminal.focus();
    if (tile.dataset.tone === "active") return;
    for (const type of ["mousedown", "mouseup"]) {
      target.dispatchEvent(new MouseEvent(type, {
        bubbles: true, cancelable: true, clientX, clientY, button: 0, buttons: type === "mousedown" ? 1 : 0,
      }));
    }
  };

  // Only the leading "spaces" pane belongs to Herdr. A program on the right
  // can emit the same ANSI colors, so stop at the verified border of each row.
  function markRailRow(row) {
    const y = rail.index.get(row);
    if (y === undefined || row === tabRow) return;
    const active = terminal.buffer.active;
    if (active.getLine(active.viewportY + y)?.getCell(rail.column)?.getChars() !== "│") return;
    for (const span of row.children) {
      if (span.style.color !== "rgb(30, 30, 46)") continue;
      if (/^─*│$/.test(span.textContent)) span.setAttribute("data-herdr-divider", "");
      break;
    }
  }

  // xterm also replaces cells on blur without emitting a terminal render event.
  const railChanges = new MutationObserver(records => {
    if (!rail || !view.active) return;
    for (const record of records) markRailRow(record.target);
  });

  function clearRail() {
    if (!rail) return;
    railChanges.disconnect();
    rail.rows.removeAttribute("data-herdr-rail");
    rail.rows.style.removeProperty("--herdr-rail-width");
    for (const span of rail.rows.querySelectorAll("[data-herdr-divider]")) span.removeAttribute("data-herdr-divider");
    rail = undefined;
  }

  function syncRail(rows, column) {
    if (rail?.rows === rows && rail.column === column && rail.cols === terminal.cols && rail.height === rows.children.length) return;
    clearRail();
    rail = { rows, column, cols: terminal.cols, height: rows.children.length, index: new WeakMap() };
    rows.setAttribute("data-herdr-rail", "");
    rows.style.setProperty("--herdr-rail-width", (column + 0.5) * 100 / terminal.cols + "%");
    for (let y = 0; y < rows.children.length; y++) {
      const row = rows.children[y];
      rail.index.set(row, y);
      markRailRow(row);
      railChanges.observe(row, { childList: true });
    }
  }

  function clear() {
    clearRail();
    layer?.remove();
    layer = undefined;
    tabs.clear();
    publish();
    tabRow?.removeAttribute("data-cage-herdr-tab-row");
    tabRow?.style.removeProperty("--herdr-tab-start");
    tabRow = undefined;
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
    let firstTab;
    for (const [col, row, program, status] of frame[1]) {
      const line = active.getLine(active.viewportY + row);
      const cell = line?.getCell(col);
      const next = line?.getCell(col + 1);
      if (!cell || !next || cell.getChars().trim() !== markers[status] || next.getChars().trim()) continue;
      if (!firstTab || col < firstTab[0]) firstTab = [col, row];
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
      const tone = cell.isBgRGB() && chrome.get(cell.getBgColor());
      if (tone) {
        if (tile.dataset.tone !== tone) tile.dataset.tone = tone;
      } else if (tile.hasAttribute("data-tone")) {
        tile.removeAttribute("data-tone");
      }
      const background = cell.isBgRGB()
        ? "#" + cell.getBgColor().toString(16).padStart(6, "0")
        : terminal.options.theme?.background;
      tile.style.backgroundColor = background || "";
      tile.style.left = col * 100 / terminal.cols + "%";
      tile.style.top = row * 100 / terminal.rows + "%";
      tile.style.width = 200 / terminal.cols + "%";
      tile.style.height = 100 / terminal.rows + "%";
    }
    const actualRow = firstTab && screen.querySelector(".xterm-rows")?.children[firstTab[1]];
    if (tabRow !== actualRow) {
      tabRow?.removeAttribute("data-cage-herdr-tab-row");
      tabRow?.style.removeProperty("--herdr-tab-start");
      tabRow = actualRow;
      tabRow?.setAttribute("data-cage-herdr-tab-row", "");
    }
    if (tabRow) tabRow.style.setProperty("--herdr-tab-start", Math.max(0, firstTab[0] - 1) * 100 / terminal.cols + "%");
    const heading = tabRow && active.getLine(active.viewportY + firstTab[1])?.translateToString(false, 0, firstTab[0]);
    const border = heading?.match(/^ +spaces +│/);
    if (border) syncRail(tabRow.parentNode, border[0].length - 1);
    else clearRail();
    for (const [key, tile] of tabs) {
      if (visible.has(key)) continue;
      tile.remove();
      tabs.delete(key);
    }
    publish();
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
  const notify = () => document.dispatchEvent(new Event("cage-tab-activity"));
  const focusObserver = new MutationObserver(notify);
  const lane = host.closest(".terminal-lane");
  if (lane) focusObserver.observe(lane, { attributes: true, attributeFilter: ["data-focused"] });
  const sizeObserver = new ResizeObserver(notify);
  sizeObserver.observe(host);
  socket.addEventListener("close", () => {
    focusObserver.disconnect();
    sizeObserver.disconnect();
    delete view.selectTab;
    if (pending !== null) cancelAnimationFrame(pending);
    observer.disconnect();
    osc.dispose();
    resize.dispose();
    render.dispose();
    buffer.dispose();
    clear();
  }, { once: true });
}
