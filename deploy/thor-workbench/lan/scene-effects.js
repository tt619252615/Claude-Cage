// Decorative layers sit behind terminal cells. No animation loop reads the terminal.
function cageWeather(id) {
  const name = id.slice(6);
  if (/^(rain|window|gpt-dew|claude-coffee|deepseek-(rain|storm)|qwen-bamboo)/.test(name)) return "rain";
  if (/(snow|snowhare|ice|slope|skate|gpt-ink)$/.test(name)) return "snow";
  if (/^deepseek-(jelly|reef|coral|otter|lotus|sand|cave|night)$|^deepseek$/.test(name)) return "bubbles";
  if (/(orchid|maple|blossom|rose|autumn|lavender|chess|ginkgo|bell|tea|breeze|peony|garden|fern|kite|osmanthus)$/.test(name)) return "petals";
  if (/^(gemini|grok|night|aria|claude-astral)/.test(name)) return "stars";
  return "glow";
}

function cageAtmosphere(id, intensity) {
  if (!id?.startsWith("herdr-") || intensity === "off") return null;
  const layer = document.createElement("span");
  layer.className = "scene-air";
  layer.setAttribute("aria-hidden", "true");
  layer.dataset.weather = cageWeather(id);
  layer.dataset.intensity = intensity || "soft";
  const count = intensity === "full" ? 22 : 10;
  for (let i = 0; i < count; i++) {
    const mote = document.createElement("i");
    mote.style.left = (3 + i * 37 % 94) + "%";
    mote.style.top = (6 + i * 61 % 87) + "%";
    mote.style.animationDelay = -(i * 1.73) + "s";
    mote.style.animationDuration = layer.dataset.weather === "rain"
      ? (1.4 + i % 5 * .25) + "s" : (5 + i % 7) + "s";
    layer.append(mote);
  }
  return layer;
}

function CageAirPreview({ id, intensity }) {
  const ref = React.useRef(null);
  React.useLayoutEffect(() => {
    const host = ref.current;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const air = cageAtmosphere(id, intensity);
    if (!air) return;
    host.append(air);
    return () => air.remove();
  }, [id, intensity]);
  return React.createElement("span", { ref, "aria-hidden": true, className: "scene-air-preview" });
}

// Herdr supplies only visible tab markers. Recheck the focused lane at click time.
function cageStatusTabs() {
  const hosts = document.querySelectorAll('.terminal-lane[data-focused=true] .terminal-host[data-cage-herdr]');
  const host = Array.from(hosts).find(el => el.clientWidth && el.clientHeight);
  if (!host) return [];
  return Array.from(host.querySelectorAll('.cage-herdr-agent-tab:not([data-program=shell])'));
}

function cageNextStatusTab(tabs, status) {
  const active = tabs.findIndex(tab => tab.dataset.tone === "active");
  for (let i = 1; i <= tabs.length; i++) {
    const tab = tabs[(active + i) % tabs.length];
    if (tab.dataset.status === status) return tab;
  }
}

function CageAgentSummary() {
  const labels = { working: "运行", blocked: "等待", done: "完成" };
  const [counts, update] = React.useState(null);
  React.useEffect(() => {
    function read() {
      const totals = { working: 0, blocked: 0, done: 0 };
      for (const tab of cageStatusTabs()) {
        if (Object.hasOwn(totals, tab.dataset.status)) totals[tab.dataset.status]++;
      }
      update(totals);
    }
    document.addEventListener("cage-tab-activity", read);
    read();
    return () => document.removeEventListener("cage-tab-activity", read);
  }, []);
  if (!counts || !Object.values(counts).some(Boolean)) return null;
  return React.createElement("div", { className: "scene-agents", role: "group", "aria-label": "当前 Herdr 可见标签" },
    Object.entries(labels).map(([status, label]) => React.createElement("button", {
      key: status, type: "button", "data-state": status, disabled: !counts[status],
      title: "定位当前 Herdr 中下一个" + label + "的可见标签",
      onClick() {
        const tab = cageNextStatusTab(cageStatusTabs(), status);
        tab?.closest(".terminal-host")?.cageHerdrView?.selectTab?.(tab);
      },
    }, label, React.createElement("strong", null, counts[status]))));
}
