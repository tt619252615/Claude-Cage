const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const script = "(" + fs.readFileSync(__dirname + "/theme-brand.js", "utf8") + ")";
const apply = vm.runInNewContext(script, { Image: class {} });
const presets = require("./herdr-presets.json");
const css = fs.readFileSync(__dirname + "/herdr-themes.css", "utf8");

test("each illustrated preset binds its own portrait, palette and local icon", () => {
  const marks = new Set();
  const colors = new Set();
  const icon = {
    href: "/cage.png",
    getAttribute(key) { return this[key]; },
    setAttribute(key, value) { this[key] = value; },
  };
  const root = {
    style: {
      setProperty(key, value) { this[key] = value; },
      removeProperty(key) { delete this[key]; },
    },
    querySelector() { return icon; },
    toggleAttribute(key, enabled) { this[key] = enabled; },
  };
  for (const { id } of presets) {
    apply(root, { preset: id, fonts: { ui: "" } });
    assert.equal(root["data-cage-default-font"], true);
    assert.equal(icon.type, "image/svg+xml");
    assert.equal(root.style["--cage-emblem"], 'url("' + icon.href + '")');
    assert.ok(fs.existsSync(__dirname + "/" + icon.href.split("/").pop()));
    marks.add(icon.href);
    const rule = css.split(':root[data-cage-preset="' + id + '"] {')[1].split("}")[0];
    assert.match(rule, /--herdr-art:/);
    assert.ok(rule.includes("/herdr-" + root.cagePortrait.source + ".webp"));
    colors.add(rule.match(/--cage-highlight: (#[a-f0-9]+);/)[1]);
    apply(root, { preset: id, fonts: { ui: "Custom" } });
    assert.equal(root["data-cage-default-font"], false);
  }
  assert.equal(marks.size, presets.length);
  assert.equal(colors.size, presets.length);
  apply(root, { preset: "codex" });
  assert.equal(icon.href, "/cage.png");
  assert.equal(icon.type, "image/png");
  assert.equal(root.style["--cage-emblem"], undefined);
  assert.equal(root["data-cage-default-font"], false);
});

test("portraits follow display density and discard late results after a theme switch", () => {
  const window = { devicePixelRatio: 1.25 };
  const image = {};
  const draws = [], pending = [], revoked = [];
  const context = { drawImage: (...args) => draws.push(args.slice(-2)) };
  let rescale;
  const render = vm.runInNewContext(script, {
    window,
    Image: function () { return image; },
    matchMedia: () => ({
      addEventListener: (_, listener) => { rescale = listener; },
      removeEventListener: () => { rescale = null; },
    }),
    document: { createElement: () => ({
      getContext: () => context,
      toBlob: callback => pending.push(callback),
    }) },
    URL: { createObjectURL: name => "blob:" + name, revokeObjectURL: url => revoked.push(url) },
  });
  const root = {
    style: {
      setProperty(key, value) { this[key] = value; },
      removeProperty(key) { delete this[key]; },
    },
    querySelector() { return null; },
    toggleAttribute(key, enabled) { this[key] = enabled; },
  };
  render(root, { preset: "herdr-rain" });
  image.onload();
  assert.equal(context.imageSmoothingQuality, "high");
  assert.deepEqual(draws, [[180, 135], [45, 45], [80, 80]]);
  pending.shift()("rain");
  assert.equal(root.style["--cage-portraits"], 'url("blob:rain")');
  window.devicePixelRatio = 2;
  rescale();
  assert.deepEqual(draws.slice(3), [[288, 216], [72, 72], [128, 128]]);
  render(root, { preset: "herdr-night" });
  image.onload();
  pending.pop()("night");
  pending.pop()("old");
  assert.equal(root.style["--cage-portraits"], 'url("blob:night")');
  render(root, { preset: "codex" });
  assert.deepEqual(revoked, ["blob:rain", "blob:night"]);
  assert.equal(root.style["--cage-portraits"], undefined);
  assert.equal(root["data-cage-portraits"], false);
  assert.equal(rescale, null);
});

test("each companion has three distinct scenes to browse", () => {
  const groups = new Map();
  for (const { id, companion, name } of presets) {
    if (!companion) continue;
    assert.ok(name.startsWith(companion + " "));
    if (!groups.has(companion)) groups.set(companion, new Set());
    groups.get(companion).add(id);
  }
  assert.deepEqual([...groups.keys()], ["GPT", "Grok", "Gemini", "DeepSeek", "千问"]);
  for (const [name, scenes] of groups) assert.equal(scenes.size, 3, name);
});
