// Cage 0.1.8 calls this handler for both keystrokes and xterm's protocol replies.
function cageTerminalInput(socket, replayingHistory, sendInput) {
  const paletteReply = /^\x1b\]4;\d+;rgb:/i;
  const otherColorReply = /^\x1b\](?:10|11|12);rgb:/i;
  const deviceReply = /^\x1b\[(?:[IO]|[?>][\d;]*c|\?[\d;]+\$y|\??\d+;\d+R|0n)$/;
  let palette = "";
  let timer;

  function flush() {
    clearTimeout(timer);
    timer = undefined;
    const batch = palette;
    palette = "";
    if (batch && socket.readyState === WebSocket.OPEN) sendInput(batch);
  }

  socket.addEventListener("close", () => {
    clearTimeout(timer);
    timer = undefined;
    palette = "";
  }, { once: true });

  return function handleInput(value) {
    const isPalette = paletteReply.test(value);
    if (replayingHistory() && (isPalette || otherColorReply.test(value) || deviceReply.test(value))) return;
    if (isPalette) {
      // Herdr requests many colors in one redraw. Preserve every live reply in order.
      if (palette.length + value.length > 1500) flush();
      palette += value;
      if (timer === undefined) timer = setTimeout(flush, 5);
      return;
    }
    if (palette) flush();
    sendInput(value);
  };
}
