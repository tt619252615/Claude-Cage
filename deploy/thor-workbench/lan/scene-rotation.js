// Keep the display override local. Only a manual preset change calls Cage's appearance API.
function createSceneRotation(scenes, username) {
  const key = "cage.sceneRotation.v1." + username;
  const catalog = new Map(scenes.filter(item => item.id.startsWith("herdr-")).map(item => [item.id, item]));
  const defaults = { enabled: false, minutes: 30, scope: "role", motion: "soft", skipped: [], disabledActions: [] };
  let config = defaults, base = "", current = "", elapsed = 0, seen = [];
  let published = "", listener, dirty = false;

  function read() {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      if (value && typeof value.enabled === "boolean" && [5, 15, 30, 60, 120].includes(value.minutes)
          && ["role", "all"].includes(value.scope)) return value;
    } catch { /* Storage may be unavailable in a private window. */ }
    return defaults;
  }

  function notify() {
    const state = JSON.stringify([config, current]);
    if (published !== state) {
      published = state;
      listener?.();
    }
  }

  function reset(id) {
    current = id;
    elapsed = 0;
    seen = [id];
  }

  function load() {
    const saved = read();
    const motion = ["soft", "full", "off"].includes(saved.motion) ? saved.motion : defaults.motion;
    const skipped = Array.isArray(saved.skipped) ? saved.skipped.filter(id => catalog.has(id)) : [];
    const disabledActions = Array.isArray(saved.disabledActions)
      ? Object.keys(cagePortraitActions).filter(name => saved.disabledActions.includes(name)) : [];
    config = { enabled: saved.enabled, minutes: saved.minutes, scope: saved.scope, motion, skipped, disabledActions };
    reset(base);
    if (config.enabled && saved.base === base && catalog.has(saved.current)) {
      current = saved.current;
      if (Number.isFinite(saved.elapsed) && saved.elapsed >= 0 && saved.elapsed < config.minutes * 60000) {
        elapsed = saved.elapsed;
      }
      if (Array.isArray(saved.seen)) seen = saved.seen.filter(id => catalog.has(id));
    }
    dirty = false;
    notify();
  }

  function save() {
    if (!dirty) return;
    try {
      localStorage.setItem(key, JSON.stringify({ ...config, base, current, elapsed, seen }));
      dirty = false;
    } catch { /* The active window still works without persistence. */ }
  }

  function configure(next, manual) {
    if (manual || next.enabled !== config.enabled || next.scope !== config.scope || next.minutes !== config.minutes) {
      if (manual) base = manual;
      reset(manual || (next.enabled ? current : base));
    }
    config = { ...defaults, ...next };
    dirty = true;
    save();
    notify();
  }

  function advance(ms) {
    if (!config.enabled || !catalog.has(base) || ms <= 0) return;
    dirty = true;
    elapsed += ms;
    if (elapsed < config.minutes * 60000) return;
    elapsed = 0;
    const role = catalog.get(current).companion;
    const candidates = [...catalog.values()].filter(item => item.id !== current && !config.skipped.includes(item.id) &&
      (config.scope === "all" || item.companion === role));
    if (!candidates.length) return;
    let pool = candidates.filter(item => !seen.includes(item.id));
    if (!pool.length) {
      seen = [];
      pool = candidates;
    }
    current = pickContrastingScene(pool, catalog.get(current)).id;
    seen.push(current);
    save();
    notify();
  }

  function attach(id, render) {
    base = id;
    listener = render;
    published = "";
    load();
    function sync(event) {
      if (event.key === key || event.key === null) load();
    }
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("storage", sync);
      save();
      listener = null;
    };
  }
  return {
    attach, configure, advance, save,
    get config() { return config; },
    get current() { return current; },
    get base() { return base; },
  };
}

function trackSceneTime(rotation) {
  const active = () => !document.hidden && document.hasFocus();
  let last = performance.now(), activity = last, flush = last;
  let focused = active();
  function tick() {
    const now = performance.now();
    // Reject delayed ticks after system sleep. Reading counts for up to three
    // minutes after input. No key values, targets or pointer positions are read.
    if (focused && now - last <= 10000 && !document.querySelector("dialog[open], .settings-page")) {
      rotation.advance(Math.max(0, Math.min(now, activity + 180000) - last));
    }
    last = now;
    if (now - flush >= 15000) {
      rotation.save();
      flush = now;
    }
  }
  function touch() {
    const now = performance.now();
    if (now - activity > 180000) last = now;
    activity = now;
  }
  function focus() {
    tick();
    focused = active();
    if (focused) touch();
    else rotation.save();
  }
  const input = ["keydown", "pointerdown", "pointermove", "wheel", "touchstart"];
  for (const name of input) window.addEventListener(name, touch, { capture: true, passive: true });
  window.addEventListener("focus", focus);
  window.addEventListener("blur", focus);
  window.addEventListener("pagehide", focus);
  window.addEventListener("pageshow", focus);
  document.addEventListener("visibilitychange", focus);
  const timer = setInterval(tick, 1000);
  return () => {
    clearInterval(timer);
    for (const name of input) window.removeEventListener(name, touch, true);
    window.removeEventListener("focus", focus);
    window.removeEventListener("blur", focus);
    window.removeEventListener("pagehide", focus);
    window.removeEventListener("pageshow", focus);
    document.removeEventListener("visibilitychange", focus);
    rotation.save();
  };
}

function useCageRotation(React, account, theme, busy, catalog, applyPreset) {
  const user = account?.unlocked && account.username;
  const id = theme.preset;
  const [, refresh] = React.useState(0);
  const rotation = React.useMemo(() => user && createSceneRotation(catalog, user), [catalog, user]);
  React.useLayoutEffect(() => {
    if (!rotation || !id?.startsWith("herdr-")) return;
    return rotation.attach(id, () => refresh(n => n + 1));
  }, [rotation, id]);
  const enabled = rotation?.config?.enabled && id?.startsWith("herdr-");
  React.useEffect(() => {
    if (enabled && !busy) return trackSceneTime(rotation);
  }, [rotation, enabled, busy, id]);
  const motion = rotation?.config?.motion;
  React.useLayoutEffect(() => {
    if (!motion || !id?.startsWith("herdr-")) return;
    const root = document.documentElement;
    root.dataset.sceneMotion = motion;
    return () => { delete root.dataset.sceneMotion; };
  }, [motion, id]);
  const disabledActions = rotation?.config?.disabledActions.join(" ");
  React.useLayoutEffect(() => {
    if (disabledActions === undefined || !id?.startsWith("herdr-")) return;
    const root = document.documentElement;
    root.dataset.disabledActions = disabledActions;
    return () => { delete root.dataset.disabledActions; };
  }, [disabledActions, id]);
  const visible = enabled && rotation.base === id ? rotation.current : id;
  const display = React.useMemo(() => visible && visible !== id ? applyPreset(theme, "dark", visible) : theme,
    [theme, id, visible, applyPreset]);
  return { theme: display, rotation };
}
