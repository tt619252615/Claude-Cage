function cageHerdrArtwork(host, socket) {
  host.cageHerdrArtwork?.();
  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const sizes = new ResizeObserver(size);
  const changes = new MutationObserver(sync);
  let air, resume;
  let mode, resolution, portrait, level;

  function size() {
    if (!mode) return;
    const w = host.clientWidth, h = host.clientHeight, d = window.devicePixelRatio || 1;
    if (mode === "herdr-rain") {
      host.toggleAttribute("data-herdr-large", w * d > 3344 || h * d > 1882);
      const limit = w * d > 4416 || h * d > 2485;
      host.style.setProperty("--herdr-rain-size", limit ? (4416 / d) + "px auto" : "cover");
      host.style.setProperty("--herdr-rain-width", (4416 / d) + "px");
      return;
    }
    const figure = Math.floor(Math.min(w * (w < 760 ? .56 : .39), h * .93 * .75, 1086 / d) * d) / d;
    const right = Math.round((w < 760 ? 0 : .034) * w * d) / d;
    host.style.setProperty("--herdr-figure-width", figure + "px");
    host.style.setProperty("--herdr-figure-right", right + "px");
  }
  function watchDensity() {
    resolution?.removeEventListener("change", watchDensity);
    resolution = matchMedia("(resolution: " + window.devicePixelRatio + "dppx)");
    resolution.addEventListener("change", watchDensity);
    size();
  }
  function quiet() {
    portrait?.pause();
    if (!air) return;
    air.hidden = true;
    clearTimeout(resume);
    resume = setTimeout(() => { if (air) air.hidden = false; }, 2400);
  }
  function sync() {
    const preset = root.dataset.cagePreset;
    air?.remove();
    clearTimeout(resume);
    air = null;
    if (typeof cageAtmosphere === "function" && host.hasAttribute("data-cage-herdr") &&
        !document.hidden && !reduced.matches && root.dataset.reducedMotion !== "true") {
      air = cageAtmosphere(preset, root.dataset.sceneMotion);
      if (air) {
        const picture = host.querySelector(":scope > .expression-frame");
        if (picture) picture.after(air);
        else host.prepend(air);
      }
    }
    const active = host.hasAttribute("data-cage-herdr") ? preset : "";
    if (active === mode && level === root.dataset.sceneMotion) return;
    level = root.dataset.sceneMotion;
    if (active !== mode) {
      mode = active;
      sizes.disconnect();
      host.removeAttribute("data-herdr-large");
      if (mode === "herdr-rain" || root.hasAttribute("data-cage-layered")) {
        sizes.observe(host);
        size();
      }
    }
    portrait?.dispose();
    if (typeof cageLivePortrait === "function") portrait = cageLivePortrait(host, mode, level);
  }
  function dispose() {
    if (host.cageHerdrArtwork !== dispose) return;
    delete host.cageHerdrArtwork;
    clearTimeout(resume);
    air?.remove();
    sizes.disconnect();
    changes.disconnect();
    resolution?.removeEventListener("change", watchDensity);
    reduced.removeEventListener("change", sync);
    document.removeEventListener("visibilitychange", sync);
    for (const name of ["keydown", "input", "compositionstart"]) host.removeEventListener(name, quiet, true);
    socket.removeEventListener("close", dispose);
    portrait?.dispose();
    host.removeAttribute("data-herdr-large");
  }
  host.cageHerdrArtwork = dispose;
  changes.observe(host, {attributes:true, attributeFilter:["data-cage-herdr"]});
  changes.observe(root, {attributes:true, attributeFilter:["data-cage-preset", "data-reduced-motion", "data-scene-motion"]});
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", sync);
  for (const name of ["keydown", "input", "compositionstart"]) host.addEventListener(name, quiet, {capture:true, passive:true});
  socket.addEventListener("close", dispose, {once:true});
  watchDensity();
  sync();
}
