function restoreCageTerminalHistory(terminal, data, done, host, socket, isFocused, fixedHerdr) {
  const history = new Uint8Array(data);
  const text = new TextDecoder().decode(history);
  if (!fixedHerdr && (!text.includes("\x1b[?2026h") || !text.includes("\x1b[?2026l") ||
      !text.includes("spaces") || !text.includes("agents"))) {
    return terminal.write(history, done);
  }

  const screenChanges = [...text.matchAll(/\x1b\[\?([0-9;]+)([hl])/g)]
    .filter(([, modes]) => modes.split(";").some(mode => ["47", "1047", "1049"].includes(mode)));
  const truncated = history.length === 512 * 1024;
  const alternate = screenChanges.at(-1)?.[2];
  if (!fixedHerdr && alternate !== "h" && (!truncated || alternate)) return terminal.write(history, done);

  // Cage retains only the last 512 KiB, which can omit Herdr's alternate-screen entry.
  if (!alternate) terminal.write(fixedHerdr ? "\x1b[?1049h\x1b[?7l\x1b[?1004h\x1b[?2004h" : "\x1b[?1049h");
  if (fixedHerdr) {
    return terminal.write(history, () => {
      done();
      if (socket.readyState !== WebSocket.OPEN) return;
      if (terminal.buffer.active.type !== "alternate") {
        terminal.write("\x1b[?1049h\x1b[?7l\x1b[?1004h\x1b[?2004h");
      }
      const observer = new ResizeObserver(() => {
        if (!host.clientWidth || !host.clientHeight) return;
        observer.disconnect();
        if (socket.readyState === WebSocket.OPEN) {
          // Ask for a fresh frame once replay has finished and the terminal is visible.
          fetch("/cage-lan/herdr-redraw/" + encodeURIComponent(fixedHerdr), { method: "POST" })
            .catch(() => {});
        }
      });
      socket.addEventListener("close", () => observer.disconnect(), { once: true });
      observer.observe(host);
    });
  }
  terminal.write(history, () => {
    done();
    if (socket.readyState !== WebSocket.OPEN) return;
    let visible = false;
    let restoring = false;
    const isVisible = () => document.visibilityState !== "hidden" &&
      host.clientWidth > 0 && host.clientHeight > 0;
    const resize = reduction => socket.send(JSON.stringify({
      type: "resize", cols: terminal.cols - reduction, rows: terminal.rows,
    }));
    const redraw = () => {
      if (restoring || !isVisible() || socket.readyState !== WebSocket.OPEN ||
          terminal.buffer.active.type !== "alternate" || terminal.cols < 2) return;
      restoring = true;
      // Another viewer can leave cells outside the last frame at a different size.
      terminal.write("\x1b[2J");
      // A real size change makes Herdr send a complete frame at this viewer's dimensions.
      resize(1);
      setTimeout(() => {
        restoring = false;
        if (socket.readyState === WebSocket.OPEN) resize(0);
      }, 90);
    };
    const observer = new ResizeObserver(() => {
      const wasVisible = visible;
      visible = isVisible();
      if (visible && !wasVisible) redraw();
    });
    const onFocus = () => { if (isFocused()) redraw(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    socket.addEventListener("close", () => {
      observer.disconnect();
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    }, { once: true });
    observer.observe(host);
  });
}
