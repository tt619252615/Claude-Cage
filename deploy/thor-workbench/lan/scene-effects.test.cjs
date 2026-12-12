const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

function element() {
  return {
    children: [], dataset: {}, style: {},
    append(child) { this.children.push(child); },
    setAttribute(name, value) { this[name] = value; },
  };
}
const context = { document: { createElement: element } };
vm.runInNewContext(fs.readFileSync(__dirname + "/scene-effects.js", "utf8"), context);

test("scene effects follow the artwork and stay decorative", () => {
  const { cageAtmosphere } = context;
  assert.equal(cageAtmosphere("herdr-rain", "off"), null);
  assert.equal(cageAtmosphere("codex", "soft"), null);
  const effects = new Set();
  for (const scene of [...require("./herdr-presets.json"), ...require("./scene-library.json")]) {
    const layer = cageAtmosphere(scene.id, "soft");
    assert.equal(layer["aria-hidden"], "true");
    assert.equal(layer.children.length, 10);
    effects.add(layer.dataset.weather);
  }
  assert.equal(effects.size, 6);
  assert.equal(cageAtmosphere("herdr-qwen-snow", "full").children.length, 22);
  assert.equal(cageAtmosphere("herdr-claude-coffee").dataset.weather, "rain");
});

test("status shortcut cycles through visible matches from the active tab", () => {
  const { cageNextStatusTab } = context;
  const tabs = ["blocked", "working", "blocked"].map(status => ({ dataset: { status } }));
  assert.equal(cageNextStatusTab(tabs, "blocked"), tabs[0]);
  tabs[0].dataset.tone = "active";
  assert.equal(cageNextStatusTab(tabs, "blocked"), tabs[2]);
  tabs[0].dataset.tone = "tab";
  tabs[2].dataset.tone = "active";
  assert.equal(cageNextStatusTab(tabs, "blocked"), tabs[0]);
  assert.equal(cageNextStatusTab(tabs, "done"), undefined);
  assert.equal(cageNextStatusTab([], "working"), undefined);
});
