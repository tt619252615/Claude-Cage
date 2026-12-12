function cageSidebar(React, jsx) {
  const key = "cage-lan.show-history";
  const [showHistory, setShowHistory] = React.useState(() => {
    try { return localStorage.getItem(key) === "true"; }
    catch { return false; }
  });

  const toggle = jsx("button", {
    type: "button",
    className: "cage-history-toggle",
    "aria-pressed": showHistory,
    title: showHistory ? "隐藏 Claude 会话记录, 保留终端" : "在终端列表中显示 Claude 会话记录",
    children: "会话记录",
    onClick() {
      setShowHistory(!showHistory);
      try { localStorage.setItem(key, String(!showHistory)); }
      catch { /* Private windows may only keep the choice until reload. */ }
    },
  });

  function navigateProjects(event) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        event.nativeEvent?.isComposing || !event.target.matches(".project-disclosure")) return;
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    const projects = Array.from(event.currentTarget.querySelectorAll(".project-disclosure:enabled"));
    const current = projects.indexOf(event.target);
    if (current < 0) return;
    const last = projects.length - 1;
    const next = event.key === "Home" ? 0 : event.key === "End" ? last :
      current + (event.key === "ArrowUp" ? -1 : 1);
    event.preventDefault();
    projects[Math.min(last, Math.max(0, next))].focus();
  }

  function projectRows(rows, expanded, limit) {
    // Keep native row order and IDs for drag, resume and archive. Only history is paged.
    let count = 0;
    const visible = [];
    for (const row of rows) {
      if (!row.historySession) {
        visible.push(row);
        continue;
      }
      if (!showHistory) continue;
      count++;
      if (!expanded && count > limit) continue;
      const command = row.title?.match(/^<command-(?:name|message)>\s*([^<]+)/);
      visible.push(command ? { ...row, title: command[1].trim() || "Claude Code" } : row);
    }
    return { visible, more: count > limit };
  }
  return { toggle, projectRows, navigateProjects };
}
