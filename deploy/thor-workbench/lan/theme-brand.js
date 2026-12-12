function cageThemeBrand(root, theme) {
  // Use the resolved theme (including system mode), never a second saved preference.
  const marks = new Map([
    ["herdr-rain", "paper-swallow"],
    ["herdr-rain-original", "letter"],
    ["herdr-window", "window"],
    ["herdr-night", "moon"],
    ["herdr-amber", "book"],
  ]);
  const mark = marks.get(theme.preset);
  const href = mark ? "/cage-lan/" + mark + ".svg" : "/cage.png";
  root.toggleAttribute("data-cage-default-font", !!mark && !theme.fonts?.ui);
  if (mark) root.style.setProperty("--cage-emblem", 'url("' + href + '")');
  else root.style.removeProperty("--cage-emblem");

  const icon = root.querySelector('link[rel="icon"]');
  if (icon && icon.getAttribute("href") !== href) {
    icon.type = mark ? "image/svg+xml" : "image/png";
    icon.setAttribute("href", href);
  }
}
