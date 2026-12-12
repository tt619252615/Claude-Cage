const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const apply = vm.runInNewContext("(" + fs.readFileSync(__dirname + "/theme-brand.js", "utf8") + ")");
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
    assert.match(rule, /--avatar-crop:/);
    assert.match(rule, /--herdr-figure:|--portrait-position:/);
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
