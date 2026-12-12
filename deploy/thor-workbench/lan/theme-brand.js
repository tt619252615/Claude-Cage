function cageThemeBrand(root, theme, catalog = []) {
  // Source coordinates in the existing scene, [left, top, width] for the banner and face.
  const scenes = new Map([
    ["herdr-rain", ["paper-swallow", "rain-refined-v2", [2462, 630, 824], [2532, 654, 458]]],
    ["herdr-rain-original", ["letter", "rain", [1176, 270, 435], [1285, 284, 245]]],
    ["herdr-window", ["window", "window-figure-v2", [0, -40, 1086], [202, 32, 534]]],
    ["herdr-night", ["moon", "night-figure-v2", [0, -40, 1086], [220, 64, 548]]],
    ["herdr-amber", ["book", "amber", [929, 37, 743], [1110, 66, 370]]],
    ["herdr-snow", ["snowflake", "snow-v2", [1080, 0, 610], [1206, 60, 400]]],
    ["herdr-lotus", ["firefly", "lotus-v2", [1050, 44, 663], [1198, 80, 396]]],
    ["herdr-sea", ["sail", "sea-v2", [1070, 30, 623], [1196, 70, 390]]],
    ["herdr-blossom", ["sakura", "blossom-v2", [1080, 0, 588], [1193, 38, 378]]],
    ["herdr-tide", ["beacon", "tide-v2", [1100, 22, 570], [1207, 58, 388]]],
    ["herdr-maple", ["maple", "maple-v2", [1090, 39, 580], [1225, 93, 382]]],
    ["herdr-aria", ["note", "aria-v2", [1080, 16, 595], [1191, 61, 385]]],
    ["herdr-gpt", ["cube", "gpt-v2", [1000, 0, 590], [1115, 14, 380]]],
    ["herdr-grok", ["orbit", "grok-v2", [1040, 0, 610], [1164, 66, 381]]],
    ["herdr-gemini", ["twins", "gemini-v2", [1144, 93, 530], [1240, 121, 340]]],
    ["herdr-deepseek", ["whale", "deepseek-v2", [1104, 22, 568], [1218, 55, 366]]],
    ["herdr-qwen", ["lantern", "qwen-v2", [1092, 0, 560], [1194, 35, 350]]],
    ["herdr-gpt-fern", ["butterfly", "gpt-fern-v2", [1000, 0, 596], [1102, 33, 383]]],
    ["herdr-grok-neon", ["bolt", "grok-neon-v2", [1084, 12, 590], [1185, 47, 389]]],
    ["herdr-gemini-harp", ["lyre", "gemini-harp-v2", [1132, 0, 548], [1224, 31, 354]]],
    ["herdr-deepseek-ice", ["aurora", "deepseek-ice-v2", [1070, 0, 590], [1188, 9, 358]]],
    ["herdr-qwen-bamboo", ["bamboo", "qwen-bamboo-v2", [1080, 12, 580], [1190, 54, 370]]],
    ["herdr-gpt-rail", ["teacup", "gpt-rail-v2", [1000, 0, 590], [1119, 30, 366]]],
    ["herdr-grok-eclipse", ["eclipse", "grok-eclipse-v2", [1080, 0, 580], [1196, 25, 360]]],
    ["herdr-gemini-carnival", ["firework", "gemini-carnival-v2", [1132, 70, 532], [1234, 65, 336]]],
    ["herdr-deepseek-jelly", ["jellyfish", "deepseek-jelly-v2", [1090, 53, 566], [1194, 88, 345]]],
    ["herdr-qwen-festival", ["rabbit", "qwen-festival-v2", [1070, 10, 594], [1182, 48, 373]]],
  ]);
  const scene = catalog.find(item => item.id === theme.preset && item.face);
  if (scene) {
    const [x, y, width] = scene.face;
    const banner = scene.layered ? [0, -40, 1086] : [Math.min(1090, x + width / 2 - 290), Math.max(0, y + width / 2 - 226), 580];
    const image = scene.id.slice(6) + (scene.layered ? "-figure-v2" : "-v" + (scene.revision || 2));
    scenes.set(scene.id, [scene.id, image, banner, scene.face]);
  }
  const [mark, source, banner, face] = scenes.get(theme.preset) || [];
  root.toggleAttribute("data-cage-art-style", !!scene && !scene.layered);
  root.toggleAttribute("data-cage-layered", !!source?.includes("-figure-"));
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
