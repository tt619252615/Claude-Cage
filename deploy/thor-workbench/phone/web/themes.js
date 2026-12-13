"use strict";

const phoneThemes = (() => {
  const el = (id) => document.getElementById(id);
  const dialog = el("gallery"),
    root = document.documentElement;
  const key = "herdr-phone-theme-v1";
  const system = matchMedia("(prefers-color-scheme: dark)");
  let catalogue,
    desktop,
    nextSync = 0;
  let selected = "follow",
    pendingTheme = "follow",
    strength = 35;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && typeof saved.id === "string") selected = saved.id;
    if (Number.isInteger(saved?.strength)) strength = Math.max(0, Math.min(saved.strength, 50));
  } catch {}

  function find(id) {
    if (id === "original") return null;
    if (id === "follow" && desktop) {
      const mode = desktop.mode === "system" ? (system.matches ? "dark" : "light") : desktop.mode;
      const preset = desktop[mode];
      id = preset?.startsWith("herdr-") ? preset : mode + "-" + preset;
    }
    return catalogue.find((t) => t.id === id) || catalogue[0];
  }
  function paintTheme(theme) {
    root.classList.toggle("themed", !!theme);
    root.classList.toggle("light", theme?.group === "浅色");
    root.style.setProperty("--theme-base", theme?.base || "#101413");
    root.style.setProperty("--theme-accent", theme?.accent || "#d9ed9c");
    root.style.setProperty("--theme-ink", theme?.ink || "color-mix(in srgb, white 86%, var(--theme-accent))");
    root.style.setProperty("--density", strength / 100);
    document.querySelector('meta[name="theme-color"]').content = theme?.base || "#161b1a";
    const avatar = el("avatar");
    avatar.style.backgroundImage = "";
    avatar.classList.remove("portrait");
    picture(el("art"), theme, avatar);
  }
  function picture(box, theme, avatar) {
    box.replaceChildren();
    if (!theme?.art) return;
    const src = (name) => "/cage-lan/" + name;
    const image = new Image();
    image.alt = "";
    image.onload = () => {
      if (image.parentElement !== box) return;
      const [x, y, side] = theme.face;
      const cx = (x + side / 2) / image.naturalWidth;
      if (!theme.figure) image.style.objectPosition = cx * 100 + "% 20%";
      if (avatar) {
        avatar.style.backgroundImage = 'url("' + image.src + '")';
        avatar.style.backgroundSize = (image.naturalWidth / side) * 100 + "% auto";
        avatar.style.backgroundPosition =
          (100 * x) / (image.naturalWidth - side) + "% " + (100 * y) / (image.naturalHeight - side) + "%";
        avatar.classList.add("portrait");
      }
    };
    image.onerror = () => {
      if (image.parentElement === box) image.remove();
    };
    if (theme.figure) {
      const room = new Image();
      room.src = src(theme.art);
      room.alt = "";
      room.onerror = () => room.remove();
      box.append(room);
      image.className = "figure";
    }
    box.append(image);
    image.src = src(theme.figure || theme.art);
  }
  function populate(group) {
    el("group").value = group;
    const items = catalogue.filter((t) => t.group === group);
    el("scene").replaceChildren(...items.map((t) => new Option(t.name, t.id)));
    return items;
  }
  function preview(id) {
    pendingTheme = id;
    const t = find(id);
    const panel = el("scenePreview");
    panel.style.backgroundColor = t?.base || "#101413";
    panel.style.color = t?.ink || "#ebefe9";
    panel.style.setProperty("--sample", t?.accent || "#d9ed9c");
    picture(panel, t);
    if (!t?.art) panel.append("❯  Claude Code");
    el("sceneLabel").textContent = (id === "follow" ? "跟随 Cage / " : "") + (t?.name || "手机原色");
    el("follow").setAttribute("aria-pressed", String(id === "follow"));
    el("original").setAttribute("aria-pressed", String(id === "original"));
    el("density").hidden = !t?.art;
    populate(t?.group || catalogue[0].group);
    el("scene").value = t?.id || "";
  }
  el("scenes").onclick = () => {
    el("strength").value = strength;
    el("percent").value = strength + "%";
    preview(selected);
    dialog.showModal();
  };
  el("cancelTheme").onclick = () => dialog.close();
  el("follow").onclick = () => preview("follow");
  el("original").onclick = () => preview("original");
  el("strength").oninput = () => {
    el("percent").value = el("strength").value + "%";
  };
  el("group").onchange = () => preview(populate(el("group").value)[0].id);
  el("scene").onchange = () => preview(el("scene").value);
  el("random").onclick = () => {
    const items = catalogue.filter((t) => t.group === el("group").value && t !== find(pendingTheme));
    preview(items[Math.floor(Math.random() * items.length)].id);
  };
  el("applyTheme").onclick = () => {
    selected = pendingTheme;
    strength = Number(el("strength").value);
    try {
      localStorage.setItem(key, JSON.stringify({ id: selected, strength }));
    } catch {}
    paintTheme(find(selected));
    dialog.close();
  };
  system.addEventListener("change", () => {
    if (catalogue && selected === "follow") paintTheme(find(selected));
  });
  return {
    async sync() {
      if (Date.now() < nextSync) return;
      nextSync = Date.now() + 60000;
      try {
        const first = !catalogue;
        if (first) {
          catalogue = await (await fetch("/themes.json")).json();
          const groups = new Set(catalogue.map((t) => t.group));
          el("group").replaceChildren(...Array.from(groups, (g) => new Option(g, g)));
          el("scenes").hidden = false;
          if (selected !== "follow") paintTheme(find(selected));
        }
        const response = await fetch("/api/theme", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Herdr-Mobile": "1" },
          body: "{}",
        });
        if (!response.ok) return;
        const data = await response.json();
        if (JSON.stringify(data) !== JSON.stringify(desktop)) {
          desktop = data;
          if (selected === "follow") paintTheme(find(selected));
        }
      } catch {
        nextSync = Date.now() + 10000;
      }
    },
  };
})();
