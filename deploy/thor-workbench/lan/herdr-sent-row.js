function herdrSentRow(lines, row, columns) {
  const gray = 0x03373737, white = 0x03ffffff, muted = 0x03999999;
  const current = lines.get(row);
  let start, end;
  // Wrapped message lines share the same right-hand pane and follow its prompt.
  for (let i = row; i >= 0; i--) {
    const line = i === row ? current : lines.get(i);
    if (!line) return;
    let right = Math.min(columns, line.length);
    if (right && line.getBg(right - 1) !== gray) right--;
    if (!right || line.getBg(right - 1) !== gray) return;
    let left = right - 1;
    while (left && line.getBg(left - 1) === gray) left--;
    if (i === row) { start = left; end = right; }
    if (left !== start || right !== end || right - left < 3) return;
    const prompt = line.getCodePoint(left) === 0x276f && line.getFg(left) === muted &&
      line.getCodePoint(left + 1) === 32 && line.getFg(left + 1) === muted;
    let hasText = false;
    for (let col = left + (prompt ? 2 : 0); col < right; col++) {
      const fg = line.getFg(col), ch = line.getCodePoint(col);
      if (fg === white) { if (ch > 32) hasText = true; }
      else if (fg !== 0 || ch !== 32) return;
    }
    if (!hasText) return;
    if (prompt) return { line: current, start, end };
  }
}
