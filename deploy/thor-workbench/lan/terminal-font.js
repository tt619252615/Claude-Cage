function useCageTerminalFont(React, theme) {
  const enabled = theme.preset?.startsWith("herdr-") && !theme.fonts.code;
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    if (!enabled || ready || !document.fonts?.load) return;
    // xterm measures cells when its options change. Wait for the actual face
    // so the grid never uses one font's measurements to render another.
    let current = true;
    document.fonts.load('400 13px "Cage Cascadia Mono"').then(faces => {
      if (current && faces.length) setReady(true);
    }).catch(() => { /* Cage's system font remains usable offline. */ });
    return () => { current = false; };
  }, [enabled, ready]);

  // Only the resolved theme is used for display. Keep saved preferences intact.
  return React.useMemo(() => {
    if (!enabled || !ready) return theme;
    const code = '"Cage Cascadia Mono", "Cage Han", "Microsoft YaHei UI", "PingFang SC", "Noto Sans CJK SC", "WenQuanYi Micro Hei", monospace';
    return { ...theme, fonts: { ...theme.fonts, code } };
  }, [theme, enabled, ready]);
}
