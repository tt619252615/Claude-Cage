function pickContrastingScene(pool, previous) {
  const contrasting = pool.filter(item => item.artStyle !== previous.artStyle && item.tone !== previous.tone);
  const choices = contrasting.length ? contrasting : pool;
  return choices[Math.floor(Math.random() * choices.length)];
}

// Mounted once in Cage's sidebar. The preview never writes to the appearance store.
function CageSceneGallery() {
  const h = React.createElement;
  const { theme, loading, saving, update, retry, rotation } = useAppearance();
  const [selected, select] = React.useState(null);
  const [character, setCharacter] = React.useState("");
  const [draft, setDraft] = React.useState(null);
  const [showActions, setShowActions] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const dialog = React.useRef(null);
  const trigger = React.useRef(null);
  const hero = React.useRef(null);
  const portrait = React.useRef(null);
  const scenes = themeCatalog.filter(item => item.id.startsWith("herdr-"));
  const active = scenes.find(item => item.id === theme.preset);
  const preview = scenes.find(item => item.id === selected) || active;
  React.useLayoutEffect(() => {
    const panel = dialog.current;
    if (!panel) return;
    const opening = !panel.open;
    if (opening) panel.showModal();
    const card = panel.querySelector(".scene-choice[aria-pressed=true]");
    if (opening) card?.focus({ preventScroll: true });
    if (!card) return;
    const reveal = () => card.scrollIntoView({ block: "nearest" });
    reveal();
    const sizes = new ResizeObserver(reveal);
    sizes.observe(card.parentElement);
    return () => sizes.disconnect();
  }, [selected, character, draft?.enabled]);

  const options = draft || rotation?.config;
  React.useLayoutEffect(() => {
    if (!hero.current || !selected) return;
    const live = cageLivePortrait(hero.current, selected, options?.motion);
    portrait.current = live;
    return () => {
      portrait.current = null;
      live?.dispose();
    };
  }, [selected, options?.motion]);

  if (!active) return null;
  const companions = !!preview.companion;
  const actions = Object.keys(cagePortraitActions);
  const disabled = options?.disabledActions || [];
  const enabled = actions.filter(name => !disabled.includes(name));
  const invite = options?.motion === "off" ? "静态预览" : disabled.includes("nod") ? "移近跟随" :
    "移近跟随 / 轻触点头";
  const characters = [...new Set(scenes.map(item => item.companion).filter(Boolean))];
  const choices = scenes.filter(item => character ? item.companion === character : !!item.companion === companions);
  const unchanged = preview.id === active.id;
  const changed = draft && JSON.stringify(draft) !== JSON.stringify(rotation.config);
  const skipped = options?.skipped || [];
  const skipPreview = skipped.includes(preview.id);
  const available = choices.filter(item => item !== preview && !skipped.includes(item.id));
  function edit(value) {
    const next = { ...options, ...value };
    if (value.disabledActions) next.disabledActions = actions.filter(name => value.disabledActions.includes(name));
    setDraft(next);
  }
  function close() {
    if (saving) return;
    setFailed(false);
    setShowActions(false);
    dialog.current?.close();
    select(null);
    setCharacter("");
    setDraft(null);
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
    const ok = unchanged ? (!failed || await retry()) : await update(current => ({
      ...current, darkTheme: applyThemePreset(current.darkTheme, "dark", preview.id),
    }));
    setFailed(!ok);
    if (!ok) return;
    if (rotation && (changed || !unchanged)) rotation.configure(options, unchanged ? null : preview.id);
    if (dialog.current?.open) close();
  }
  function actionSettings() {
    return h("div", { className: "scene-actions", role: "group", "aria-label": "人物动作" },
      actions.map(name => h("label", { key: name },
        h("input", { type: "checkbox", checked: enabled.includes(name),
          onChange: event => edit({ disabledActions: event.target.checked
            ? disabled.filter(key => key !== name) : [...disabled, name] }) }),
        cagePortraitActions[name])),
      h("button", { type: "button", onClick: () => edit({ disabledActions: enabled.length ? actions : [] }) },
        enabled.length ? "全部关闭" : "全部开启"),
      h("small", null, "前四项待机时轮换, 点头仅在点击插画时触发. 眨眼和呼吸不受影响."));
  }
  function scheduleHint() {
    const saved = rotation.config;
    if (!options.enabled) return saved.enabled ? "保存后恢复手动选择的主题" : "仅在此浏览器生效";
    if (!saved.enabled || options.minutes !== saved.minutes || options.scope !== saved.scope) {
      return "前台阅读也计时, 保存后重新开始";
    }
    const left = rotation.remainingSeconds;
    return "关闭图览后继续计时, 还剩 " + Math.floor(left / 60) + " 分 " + left % 60 + " 秒";
  }
  function schedule() {
    if (!options) return null;
    return h("div", { className: "scene-schedule" },
      h("button", { type: "button", role: "switch", "aria-checked": options.enabled,
        onClick: () => edit({ enabled: !options.enabled }) },
        h("span", { "aria-hidden": true }), "自动换景"),
      options.enabled && h("select", { "aria-label": "使用时长", value: options.minutes,
        onChange: e => edit({ minutes: Number(e.target.value) }) },
        [5, 15, 30, 60, 120].map(n => h("option", { key: n, value: n }, "每 " + n + " 分钟"))),
      options.enabled && h("select", { "aria-label": "轮换范围", value: options.scope,
        onChange: e => edit({ scope: e.target.value }) },
        h("option", { value: "role" }, "当前角色"), h("option", { value: "all" }, "全部角色")),
      h("small", null, scheduleHint()));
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
    if (available.length) select(pickContrastingScene(available, preview).id);
  }
  return h(React.Fragment, null,
    h(CageAgentSummary),
    h("button", {
      type: "button", ref: trigger, className: "cage-scene-trigger",
      "aria-haspopup": "dialog", "aria-label": "切换插画主题", title: active.name + " / 切换插画主题",
      onClick: () => select(active.id),
    }, h("span", { "aria-hidden": true }, rotation?.config?.enabled ? "↻" : "✦"), "换景"),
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
        type: "button", key: preview.id, ref: hero, className: "scene-hero", "data-scene": preview.id,
        "data-motion": options?.motion, "data-disabled-actions": disabled.join(" "),
        "aria-label": "与插画互动", onClick: cageSceneSpark,
      }, h("span", { className: "scene-art" }),
        h(CageAirPreview, { id: preview.id, intensity: options?.motion }),
        h("span", { className: "scene-invite", "aria-hidden": true }, "✦ " + invite),
        h("span", { className: "scene-caption", "aria-live": "polite" },
          h("strong", null, preview.name), h("span", null, preview.description))),
      companions && h("div", { className: "scene-characters", role: "group", "aria-label": "按角色筛选" },
        ["", ...characters].map(filterButton)),
      h("div", { key: character || (companions ? "companions" : "lady"), className: "scene-choices", "data-companions": companions, "data-filtered": !!character, onKeyDown: move },
        choices.map(item => h("button", {
          type: "button", key: item.id, className: "scene-choice", "data-scene": item.id,
          "aria-pressed": preview.id === item.id, "aria-current": active === item ? "true" : undefined,
          onClick: () => select(item.id),
        }, item.artStyle && !item.layered ? h("img", { className: "scene-art", loading: "lazy", alt: "",
          src: "/cage-lan/thumb-" + item.id + "-v" + (item.revision || 2) + ".webp" }) : h("span", { className: "scene-art" }),
          h("span", { className: "scene-label" },
          character ? item.name.slice(character.length).trim() : item.name),
          cagePortraitPoses[item.id] && h("span", { className: "scene-live-tag" }, "分层"),
          skipped.includes(item.id) && h("span", { className: "scene-skipped", title: "已跳过轮换" }, "跳过"),
          item === active && h("span", { className: "scene-tick", title: "当前主题", "aria-label": "当前主题" }, "✓")))),
      options && h("div", { className: "scene-settings" },
        h("div", { className: "scene-intensity", role: "group", "aria-label": "场景动效" },
          h("span", null, "动效"),
          [["off", "关闭"], ["soft", "轻柔"], ["full", "生动"]].map(([value, label]) =>
            h("button", { key: value, type: "button", "aria-pressed": options.motion === value,
              onClick: () => edit({ motion: value }) }, label))),
        options.motion !== "off" && h("button", { type: "button", className: "scene-action-toggle",
          "aria-expanded": showActions, onClick: () => setShowActions(!showActions) },
          "人物动作", h("small", null, enabled.length + "/" + actions.length)),
        options.motion !== "off" && enabled.length > 0 && h("select", {
          className: "scene-action", "aria-label": "试播人物动作", value: "",
          onChange: event => portrait.current?.play(event.target.value),
        }, h("option", { value: "", disabled: true }, "试播动作"),
          enabled.map(key => h("option", { key, value: key }, cagePortraitActions[key]))),
        h("button", { type: "button", className: "scene-skip", "aria-pressed": skipPreview,
          title: "跳过后仍可手动选择, 保存后生效", onClick: () => edit({
            skipped: skipPreview ? skipped.filter(id => id !== preview.id) : [...skipped, preview.id],
          }) }, skipPreview ? "恢复轮换" : "跳过此景")),
      options && options.motion !== "off" && showActions && actionSettings(),
      schedule(),
      h("footer", null,
        changed && !unchanged && h("button", { type: "button", className: "scene-save-only",
          disabled: loading || saving, onClick: () => { rotation.configure(options); close(); } }, "仅保存设置"),
        h("button", { type: "button", className: "scene-random", disabled: !available.length, onClick: surprise },
          h("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
            strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true },
            h("path", { d: "M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c6 0 7-12 13-12h3m-3-3 3 3-3 3" })), "换一张"),
        failed && h("span", { role: "alert" }, "未保存, 请重试"),
        h("button", { type: "button", onClick: close }, "取消"),
        h("button", { type: "button", className: "scene-apply", disabled: loading || saving || (unchanged && !failed && !changed),
          onClick: apply }, saving ? "保存中" : unchanged ? (failed ? "重试保存" : changed ? "保存设置" : "正在使用") : "应用主题")))));
}

// Decorative feedback belongs only to the artwork. Never listen on a terminal.
function cageSceneSpark(event) {
  const host = event.currentTarget;
  if ((host.dataset.motion ?? document.documentElement.dataset.sceneMotion) === "off") return;
  if (!document.documentElement.dataset.cagePreset?.startsWith("herdr-") ||
      event.target.closest(".welcome-content") || document.documentElement.dataset.reducedMotion === "true" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  host.dispatchEvent(new Event("cage-portrait-greet"));
  const box = host.getBoundingClientRect();
  const x = event.detail ? event.clientX - box.left : box.width * .76;
  const y = event.detail ? event.clientY - box.top : box.height * .4;
  const burst = document.createElement("span");
  burst.className = "scene-spark";
  burst.dataset.effect = host.dataset.scene || document.documentElement.dataset.cagePreset;
  burst.dataset.weather = cageWeather(burst.dataset.effect);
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
