function isHerdrMessagePadding(line, column, columns) {
  const gray = 0x03373737;
  const white = 0x03ffffff;
  const muted = 0x03999999;
  // xterm may retain the former buffer width after a window shrinks.
  if (!columns || column >= columns || line.getBg(column) !== gray ||
      line.getFg(column) !== 0 || line.getCodePoint(column) !== 32) return false;
  const width = Math.min(line.length, columns);

  // Only the trailing, unstyled spaces of the rightmost pane are eligible.
  let end = column;
  while (end < width && line.getBg(end) === gray) {
    if (line.getCodePoint(end) !== 32 || line.getFg(end) !== 0) return false;
    end++;
  }
  if (end < width - 1) return false;
  let pos = column - 1;
  while (pos >= 0 && line.getBg(pos) === gray && line.getFg(pos) === 0 &&
         line.getCodePoint(pos) === 32) pos--;
  let hasText = false;
  while (pos >= 0 && line.getBg(pos) === gray && line.getFg(pos) === white) {
    if (line.getCodePoint(pos) > 32) hasText = true;
    pos--;
  }
  return hasText && pos >= 1 && line.getCodePoint(pos) === 32 &&
    line.getCodePoint(pos - 1) === 0x276f && line.getFg(pos) === muted &&
    line.getFg(pos - 1) === muted && line.getBg(pos) === gray && line.getBg(pos - 1) === gray;
}
