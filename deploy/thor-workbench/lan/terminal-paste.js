// Let the browser deliver text and images to Cage's existing paste handler.
// xterm can consume Ctrl+V as terminal input before a paste event is generated.
window.addEventListener("keydown", (event) => {
  if (event.isComposing || event.altKey || event.ctrlKey === event.metaKey ||
      event.key.toLowerCase() !== "v") return;
  const target = event.target;
  if (!(target instanceof HTMLElement) || !target.matches(".xterm-helper-textarea") ||
      !target.closest(".terminal-host") || target.closest("[hidden], .concealed, [aria-hidden='true']")) return;
  // Do not preventDefault: the trusted browser paste event carries clipboardData
  // without requesting extra clipboard read permission or sending a Ctrl+V byte.
  event.stopImmediatePropagation();
}, true);
