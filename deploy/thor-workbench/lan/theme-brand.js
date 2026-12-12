function cageThemeBrand(root, theme) {
  // Source coordinates in the existing scene, [left, top, width] for the banner and face.
  const scenes = new Map([
    ["herdr-rain", ["paper-swallow", "rain-refined-v2", [2462, 630, 824], [2532, 654, 458]]],
    ["herdr-rain-original", ["letter", "rain", [1176, 270, 435], [1285, 284, 245]]],
    ["herdr-window", ["window", "window-figure-v2", [0, -40, 1086], [202, 32, 534]]],
    ["herdr-night", ["moon", "night-figure-v2", [0, -40, 1086], [220, 64, 548]]],
    ["herdr-amber", ["book", "amber", [929, 37, 743], [1110, 66, 370]]],
  ]);
  const [mark, source, banner, face] = scenes.get(theme.preset) || [];
  const href = mark ? "/cage-lan/" + mark + ".svg" : "/cage.png";
  root.toggleAttribute("data-cage-default-font", !!mark && !theme.fonts?.ui);
  if (mark) root.style.setProperty("--cage-emblem", 'url("' + href + '")');
  else root.style.removeProperty("--cage-emblem");

  const icon = root.querySelector('link[rel="icon"]');
  if (icon && icon.getAttribute("href") !== href) {
    icon.type = mark ? "image/svg+xml" : "image/png";
    icon.setAttribute("href", href);
  }

  if (root.cagePortrait?.source === source) return;
  root.cagePortrait?.dispose();
  delete root.cagePortrait;
  if (!source) return;

  // Downsample once at display density. A GPU can otherwise sample individual
  // strands of the full wallpaper when painting a small CSS background.
  const image = new Image();
  let resolution, url;
  function paint() {
    const ratio = window.devicePixelRatio || 1;
    resolution = matchMedia("(resolution: " + ratio + "dppx)");
    resolution.addEventListener("change", paint, { once: true });
    const canvas = document.createElement("canvas");
    const px = size => Math.round(size * Math.min(3, ratio));
    canvas.width = px(144);
    canvas.height = px(172);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.imageSmoothingQuality = "high";
    function draw([x, y, width], left, top, w, h) {
      ctx.drawImage(image, x, y, width, width * h / w, left, top, px(w), px(h));
    }
    draw(banner, 0, 0, 144, 108);
    draw(face, 0, canvas.height - px(36), 36, 36);
    draw(face, canvas.width - px(64), canvas.height - px(64), 64, 64);
    const current = resolution;
    canvas.toBlob(blob => {
      if (!blob || resolution !== current) return;
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(blob);
      root.style.setProperty("--cage-portraits", 'url("' + url + '")');
      root.toggleAttribute("data-cage-portraits", true);
    });
  }
  function dispose() {
    image.onload = null;
    resolution?.removeEventListener("change", paint);
    resolution = null;
    if (url) URL.revokeObjectURL(url);
    root.style.removeProperty("--cage-portraits");
    root.toggleAttribute("data-cage-portraits", false);
  }
  root.cagePortrait = { source, dispose };
  image.onload = paint;
  image.src = "/cage-lan/herdr-" + source + ".webp";
}
