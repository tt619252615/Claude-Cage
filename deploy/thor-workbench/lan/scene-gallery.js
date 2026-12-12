// Mounted once in Cage's sidebar. The preview never writes to the appearance store.
function CageSceneGallery() {
  const h = B.createElement;
  const { theme, loading, saving, update, retry } = ur();
  const [selected, select] = B.useState(null);
  const [character, setCharacter] = B.useState("");
  const [failed, setFailed] = B.useState(false);
  const dialog = B.useRef(null);
  const trigger = B.useRef(null);
  const scenes = Vn.filter(item => item.id.startsWith("herdr-"));
  const active = scenes.find(item => item.id === theme.preset);
  const preview = scenes.find(item => item.id === selected) || active;
  B.useLayoutEffect(() => {
    const panel = dialog.current;
    if (!panel) return;
    const opening = !panel.open;
    if (opening) panel.showModal();
    const card = panel.querySelector(".scene-choice[aria-pressed=true]");
    if (opening) card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "nearest" });
  }, [selected, character]);

  if (!active) return null;
  const companions = !!preview.companion;
  const characters = [...new Set(scenes.map(item => item.companion).filter(Boolean))];
  const choices = scenes.filter(item => character ? item.companion === character : !!item.companion === companions);
  const unchanged = preview.id === active.id;
  function close() {
    if (saving) return;
    dialog.current?.close();
    select(null);
    setCharacter("");
    trigger.current?.focus({ preventScroll: true });
  }
  function move(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const items = Array.from(event.currentTarget.querySelectorAll(".scene-choice"));
    const index = items.indexOf(event.target);
    if (index < 0) return;
    const columns = items.filter(el => el.offsetTop === items[0].offsetTop).length;
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns };
    if (!(event.key in delta) && !["Home", "End"].includes(event.key)) return;
    const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 :
      Math.min(items.length - 1, Math.max(0, index + delta[event.key]));
    event.preventDefault();
    select(choices[next].id);
    items[next].focus();
  }
  async function apply() {
    if (saving || loading) return;
    const ok = unchanged ? await retry() : await update(current => ({
      ...current, darkTheme: Kn(current.darkTheme, "dark", preview.id),
    }));
    setFailed(!ok);
    if (ok && dialog.current?.open) close();
  }
  function group(isCompanion, label) {
    const group = scenes.filter(item => !!item.companion === isCompanion);
    return h("button", {
      type: "button", "aria-pressed": isCompanion === companions,
      onClick() {
        if (isCompanion === companions) return;
        setCharacter("");
        select(isCompanion === !!active.companion ? active.id : group[0].id);
      },
    }, label, h("small", null, group.length));
  }
  function filterButton(name) {
    return h("button", {
      type: "button", key: name, "aria-pressed": name === character,
      onClick() {
        setCharacter(name);
        if (!name || preview.companion === name) return;
        select(active.companion === name ? active.id : scenes.find(item => item.companion === name).id);
      },
    }, name || "全部");
  }
  function surprise() {
    const others = choices.filter(item => item !== preview);
    select(others[Math.floor(Math.random() * others.length)].id);
  }
  return h(B.Fragment, null,
    h("button", {
      type: "button", ref: trigger, className: "cage-scene-trigger",
      "aria-haspopup": "dialog", "aria-label": "切换插画主题", title: active.name + " / 切换插画主题",
      onClick: () => select(active.id),
    }, h("span", { "aria-hidden": true }, "✦"), "换景"),
    selected && h("dialog", {
      ref: dialog, className: "cage-gallery", "aria-label": "插画主题",
      onClick: e => { if (e.target === e.currentTarget) close(); },
      onCancel: e => { e.preventDefault(); close(); },
    }, h("div", { className: "scene-sheet" },
      h("header", null,
        h("h2", null, "插画主题"),
        h("div", { className: "scene-groups" }, group(false, "大小姐"), group(true, "AI 伙伴")),
        h("button", { type: "button", className: "scene-close", "aria-label": "关闭图览", onClick: close }, "×")),
      h("button", {
        type: "button", key: preview.id, className: "scene-hero", "data-scene": preview.id,
        "aria-label": "与插画互动", onClick: cageSceneSpark,
      }, h("span", { className: "scene-art" }),
        h("span", { className: "scene-invite", "aria-hidden": true }, "✦ 轻触插画"),
        h("span", { className: "scene-caption", "aria-live": "polite" },
          h("strong", null, preview.name), h("span", null, preview.description))),
      companions && h("div", { className: "scene-characters", role: "group", "aria-label": "按角色筛选" },
        ["", ...characters].map(filterButton)),
      h("div", { className: "scene-choices", "data-companions": companions, "data-filtered": !!character, onKeyDown: move },
        choices.map(item => h("button", {
          type: "button", key: item.id, className: "scene-choice", "data-scene": item.id,
          "aria-pressed": preview.id === item.id, "aria-current": active === item ? "true" : undefined,
          onClick: () => select(item.id),
        }, h("span", { className: "scene-art" }), h("span", { className: "scene-label" },
          character ? item.name.slice(character.length).trim() : item.name),
          item === active && h("span", { className: "scene-tick", title: "当前主题", "aria-label": "当前主题" }, "✓")))),
      h("footer", null,
        h("button", { type: "button", className: "scene-random", disabled: choices.length < 2, onClick: surprise },
          h("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
            strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true },
            h("path", { d: "M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c6 0 7-12 13-12h3m-3-3 3 3-3 3" })), "换一张"),
        failed && h("span", { role: "alert" }, "未保存, 请重试"),
        h("button", { type: "button", onClick: close }, "取消"),
        h("button", { type: "button", className: "scene-apply", disabled: loading || saving || (unchanged && !failed),
          onClick: apply }, saving ? "保存中" : unchanged ? (failed ? "重试保存" : "正在使用") : "应用主题")))));
}

// Decorative feedback belongs only to the artwork. Never listen on a terminal.
function cageSceneSpark(event) {
  const host = event.currentTarget;
  if (!document.documentElement.dataset.cagePreset?.startsWith("herdr-") ||
      event.target.closest(".welcome-content") || document.documentElement.dataset.reducedMotion === "true" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = host.getBoundingClientRect();
  const x = event.detail ? event.clientX - box.left : box.width * .76;
  const y = event.detail ? event.clientY - box.top : box.height * .4;
  const burst = document.createElement("span");
  burst.className = "scene-spark";
  burst.dataset.effect = host.dataset.scene || document.documentElement.dataset.cagePreset;
  burst.setAttribute("aria-hidden", "true");
  burst.style.setProperty("--x", x + host.scrollLeft + "px");
  burst.style.setProperty("--y", y + host.scrollTop + "px");
  for (let i = 0; i < 9; i++) {
    const mote = document.createElement("i");
    const angle = i * Math.PI * 2 / 9;
    const range = 34 + (i % 3) * 17;
    mote.style.setProperty("--dx", Math.round(Math.cos(angle) * range) + "px");
    mote.style.setProperty("--dy", Math.round(Math.sin(angle) * range - 20) + "px");
    burst.append(mote);
  }
  host.querySelector(".scene-spark")?.remove();
  host.append(burst);
  setTimeout(() => burst.remove(), 1150);
}
