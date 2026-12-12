function cageHerdrArtwork(host, socket) {
  host.cageHerdrArtwork?.();
  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const sizes = new ResizeObserver(() => { size(); rest(); });
  const changes = new MutationObserver(sync);
  let air, resume;
  let mode, resolution, eyelids, nextBlink, openEyes, index = 0;

  function size() {
    if (!mode) return;
    const w = host.clientWidth, h = host.clientHeight, d = window.devicePixelRatio || 1;
    if (mode === "herdr-rain") {
      host.toggleAttribute("data-herdr-large", w * d > 3344 || h * d > 1882);
      const limit = w * d > 4416 || h * d > 2485;
      host.style.setProperty("--herdr-rain-size", limit ? (4416 / d) + "px auto" : "cover");
      return;
    }
    const figure = Math.floor(Math.min(w * (w < 760 ? .56 : .39), h * .93 * .75, 1086 / d) * d) / d;
    const right = Math.round((w < 760 ? 0 : .034) * w * d) / d;
    const scale = figure / 1086;
    const eyeTop = mode === "herdr-window" ? 180 : 210;
    // Round the two eyelid edges independently, as the reviewed image element does.
    const pixel = value => Math.round(value * d) / d;
    const x = w - right - figure + 240 * scale;
    const y = h - (1448 - eyeTop) * scale;
    const eyeRight = pixel(x + 550 * scale), eyeBottom = pixel(y + 330 * scale);
    host.style.setProperty("--herdr-figure-width", figure + "px");
    host.style.setProperty("--herdr-figure-right", right + "px");
    host.style.setProperty("--herdr-eye-size", (eyeRight - pixel(x)) + "px " + (eyeBottom - pixel(y)) + "px");
    host.style.setProperty("--herdr-eye-right", (w - eyeRight) + "px");
    host.style.setProperty("--herdr-eye-bottom", (h - eyeBottom) + "px");
  }
  function watchDensity() {
    resolution?.removeEventListener("change", watchDensity);
    resolution = matchMedia("(resolution: " + window.devicePixelRatio + "dppx)");
    resolution.addEventListener("change", watchDensity);
    size();
  }
  function rest() {
    clearTimeout(nextBlink);
    clearTimeout(openEyes);
    host.removeAttribute("data-herdr-blink");
    const reduce = root.dataset.sceneMotion === "off" || root.dataset.reducedMotion === "true" || reduced.matches;
    if (!eyelids || document.hidden || reduce || !host.clientWidth || !host.clientHeight) return;
    nextBlink = setTimeout(() => {
      if (eyelids.complete && eyelids.naturalWidth && host.getClientRects().length) {
        host.setAttribute("data-herdr-blink", "");
        openEyes = setTimeout(rest, 140);
      } else {
        rest();
      }
    }, [5800, 7600, 9100, 6400][index++ % 4]);
  }
  function quiet() {
    rest();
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
      if (air) host.prepend(air);
    }
    const active = host.hasAttribute("data-cage-herdr") &&
      ["herdr-rain", "herdr-window", "herdr-night"].includes(preset) ? preset : "";
    if (active !== mode) {
      mode = active;
      eyelids = undefined;
      sizes.disconnect();
      host.removeAttribute("data-herdr-large");
      if (mode) {
        sizes.observe(host);
        size();
      }
      if (mode === "herdr-window" || mode === "herdr-night") {
        eyelids = new Image();
        eyelids.src = "/cage-lan/" + mode + "-lids-v2.webp";
      }
    }
    rest();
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
    clearTimeout(nextBlink);
    clearTimeout(openEyes);
    host.removeAttribute("data-herdr-blink");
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
