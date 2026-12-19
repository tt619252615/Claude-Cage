function cageHerdrView(terminal, fitAddon, host, socket, id, replayingHistory, refit) {
  host.cageHerdrView?.dispose();
  const view = { id, active: false };
  // A reconnect can reuse this host before the previous socket finishes closing.
  host.cageHerdrView = view;
  host.removeAttribute("data-cage-herdr");
  const originalFit = fitAddon.fit;
  const send = socket.send.bind(socket);
  let metadataReady = false;
  let preferredSize = terminal.options.fontSize;
  let scaledSize;
  let marker;
  let replayedMarker;
  let generation = 0;
  let viewer;
  let registered = false;
  let grid;
  let pending;
  let followUp;
  let busy = false;
  let rerun = false;
  let lastLayout;

  socket.send = message => {
    if ((!metadataReady || view.active) && typeof message === "string" && message.startsWith('{"type":"resize"')) return;
    send(message);
  };
  fitAddon.fit = () => {
    if (!view.active) return originalFit.call(fitAddon);
    if (!host.clientWidth || !host.clientHeight) return;
    if (terminal.options.fontSize !== scaledSize) preferredSize = terminal.options.fontSize;
    queueLayout();
    if (!grid) return;
    const measured = fitAddon.proposeDimensions();
    if (!measured) return;
    const scale = Math.min(measured.cols / grid.cols, measured.rows / grid.rows);
    scaledSize = Math.max(8, Math.min(preferredSize, Math.floor(terminal.options.fontSize * scale)));
    if (terminal.options.fontSize !== scaledSize) terminal.options.fontSize = scaledSize;
  };

  const setActive = active => {
    if (view.active === active) return;
    view.active = active;
    if (host.cageHerdrView === view) host.toggleAttribute("data-cage-herdr", active);
    host.style.overflow = active ? "auto" : "";
    if (active) {
      preferredSize = terminal.options.fontSize;
    } else {
      registered = false;
      grid = undefined;
      terminal.options.fontSize = preferredSize;
      scaledSize = undefined;
    }
  };

  socket.addEventListener("message", ({ data }) => {
    if (typeof data !== "string" || !data.includes('"cage-herdr-view"')) return;
    const message = JSON.parse(data);
    if (message.type !== "cage-herdr-view") return;
    metadataReady = true;
    viewer = message.viewer;
    setActive(message.active === true);
    registered = view.active;
    if (view.active && message.cols > 1 && message.rows > 1) {
      grid = { cols: message.cols, rows: message.rows };
      terminal.resize(grid.cols, grid.rows);
    }
    refit();
  });

  const endpoint = "/cage-lan/herdr-redraw/" + encodeURIComponent(id);
  const post = (action, identity) => fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...identity }),
  });
  const visible = () => document.visibilityState !== "hidden" &&
    host.clientWidth > 0 && host.clientHeight > 0;
  function queueLayout(force = false) {
    if (force === true) lastLayout = undefined;
    if (!registered || !view.active || !viewer || socket.readyState !== WebSocket.OPEN) return;
    clearTimeout(pending);
    pending = setTimeout(syncLayout, 75);
  }
  async function syncLayout() {
    if (!registered || !view.active || socket.readyState !== WebSocket.OPEN) return;
    if (busy) { rerun = true; return; }
    const shown = visible();
    const measured = shown && fitAddon.proposeDimensions();
    if (shown && !measured) return;
    const scale = terminal.options.fontSize / preferredSize;
    const proposal = shown ? {
      cols: Math.max(2, Math.min(599, Math.floor(measured.cols * scale))),
      rows: Math.max(2, Math.min(399, Math.floor(measured.rows * scale))),
    } : {};
    const key = shown ? proposal.cols + "x" + proposal.rows : "hidden";
    if (key === lastLayout) return;
    busy = true;
    try {
      const reply = await post("layout", { viewer, visible: shown, ...proposal });
      if (!reply.ok || !view.active || socket.readyState !== WebSocket.OPEN) return;
      lastLayout = key;
      clearTimeout(followUp);
      if (!shown) return;
      const shared = await reply.json();
      const changed = !grid || terminal.cols !== shared.cols || terminal.rows !== shared.rows;
      grid = shared;
      if (changed) {
        terminal.resize(grid.cols, grid.rows);
        if (terminal.buffer.active.type === "alternate") terminal.write("\x1b[2J");
        fetch(endpoint, { method: "POST" }).catch(() => {});
      }
      fitAddon.fit();
      // When another viewer closes, fit the remaining window without requiring a click.
      if (shared.cols !== proposal.cols || shared.rows !== proposal.rows) {
        followUp = setTimeout(() => queueLayout(true), 2500);
      }
    } catch {
      // Existing terminal output stays available if layout negotiation is interrupted.
    } finally {
      busy = false;
      if (rerun) { rerun = false; queueLayout(); }
    }
  }
  const visibilityChanged = () => queueLayout(true);
  const observer = new ResizeObserver(() => queueLayout());
  observer.observe(host);
  document.addEventListener("visibilitychange", visibilityChanged);
  window.addEventListener("focus", visibilityChanged);
  const register = async (identity, current) => {
    for (let attempt = 0; attempt < 4; attempt++) {
      if (current !== generation) return false;
      try {
        const reply = await post("register", identity);
        if (reply.ok) return true;
        if (reply.status !== 409) return false;
      } catch { return false; }
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    return false;
  };
  view.historyFinished = async () => {
    const identity = replayedMarker;
    replayedMarker = undefined;
    if (view.active) {
      if (terminal.buffer.active.type !== "alternate") terminal.write("\x1b[?1049h\x1b[?7l\x1b[?1004h\x1b[?2004h");
      fetch(endpoint, { method: "POST" }).catch(() => {});
      return;
    }
    if (!identity) return;
    const current = ++generation;
    if (!(await register(identity, current)) || current !== generation || socket.readyState !== WebSocket.OPEN) return;
    marker = identity.token;
    setActive(true);
    registered = true;
    refit();
    if (terminal.buffer.active.type !== "alternate") terminal.write("\x1b[?1049h");
    fetch(endpoint, { method: "POST" }).catch(() => {});
  };

  const handler = terminal.parser.registerOscHandler(777, data => {
    const match = /^cage-herdr;(start|stop);(\d{1,4});([0-9a-f-]{36})$/.exec(data);
    if (!match) return false;
    const identity = { tty: Number(match[2]), token: match[3] };
    if (replayingHistory()) {
      if (match[1] === "start") replayedMarker = identity;
      else if (replayedMarker?.token === identity.token) replayedMarker = undefined;
      return true;
    }
    if (match[1] === "start") {
      marker = identity.token;
      setActive(true);
      refit();
      const current = ++generation;
      register(identity, current).then(ok => {
        if (!ok || current !== generation) return;
        registered = true;
        queueLayout(true);
      });
    } else if (marker === identity.token || (view.active && !marker)) {
      marker = undefined;
      generation++;
      setActive(false);
      refit();
      post("release", identity).catch(() => {});
    }
    return true;
  });
  view.dispose = () => {
    socket.removeEventListener("close", view.dispose);
    if (host.cageHerdrView === view) {
      setActive(false);
      fitAddon.fit = originalFit;
      host.removeAttribute("data-cage-herdr");
      delete host.cageHerdrView;
    }
    generation++;
    clearTimeout(pending);
    clearTimeout(followUp);
    observer.disconnect();
    document.removeEventListener("visibilitychange", visibilityChanged);
    window.removeEventListener("focus", visibilityChanged);
    handler.dispose();
  };
  socket.addEventListener("close", view.dispose, { once: true });
  return view;
}
